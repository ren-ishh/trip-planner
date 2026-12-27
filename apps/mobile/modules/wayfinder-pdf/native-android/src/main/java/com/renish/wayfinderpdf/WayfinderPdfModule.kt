package com.renish.wayfinderpdf

import android.graphics.BitmapFactory
import android.media.ExifInterface
import android.graphics.Matrix
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.util.concurrent.TimeUnit
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.math.max

class WayfinderPdfModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("WayfinderPdf")
    // Only read bounded private vault files. Bundled Latin model, no upload.
    AsyncFunction("recognize") { name: String ->
      require(Regex("[a-f0-9-]{36}[.](pdf|jpg|png)").matches(name))
      val context = requireNotNull(appContext.reactContext)
      val file = File(File(context.filesDir, "vault"), name)
      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      var bitmap: Bitmap? = null
      try {
        val input = if (name.endsWith(".pdf")) {
          ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
            PdfRenderer(fd).use { document ->
              document.openPage(0).use { page ->
                val scale = 1800.0 / max(page.width,page.height)
                val image = Bitmap.createBitmap(max(1,(page.width*scale).toInt()),max(1,(page.height*scale).toInt()),Bitmap.Config.ARGB_8888)
                bitmap = image
                image.eraseColor(Color.WHITE)
                page.render(image,null,null,PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                InputImage.fromBitmap(image,0)
              }
            }
          }
        } else {
          val bounds=BitmapFactory.Options().apply { inJustDecodeBounds=true }
          BitmapFactory.decodeFile(file.path,bounds)
          require(bounds.outWidth>0 && bounds.outHeight>0 && bounds.outWidth.toLong()*bounds.outHeight<=100_000_000L)
          var sample=1
          while (max(bounds.outWidth,bounds.outHeight)/sample>2400) sample*=2
          val image=requireNotNull(BitmapFactory.decodeFile(file.path,BitmapFactory.Options().apply { inSampleSize=sample }))
          bitmap=image
          val orientation=runCatching{ExifInterface(file.path).getAttributeInt(ExifInterface.TAG_ORIENTATION,ExifInterface.ORIENTATION_NORMAL)}.getOrDefault(ExifInterface.ORIENTATION_NORMAL)
          val matrix=Matrix()
          when(orientation){
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.setScale(-1f,1f)
            ExifInterface.ORIENTATION_ROTATE_180 -> matrix.setRotate(180f)
            ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.setScale(1f,-1f)
            ExifInterface.ORIENTATION_TRANSPOSE -> {matrix.setRotate(90f);matrix.postScale(-1f,1f)}
            ExifInterface.ORIENTATION_ROTATE_90 -> matrix.setRotate(90f)
            ExifInterface.ORIENTATION_TRANSVERSE -> {matrix.setRotate(-90f);matrix.postScale(-1f,1f)}
            ExifInterface.ORIENTATION_ROTATE_270 -> matrix.setRotate(270f)
          }
          val upright=if(matrix.isIdentity)image else Bitmap.createBitmap(image,0,0,image.width,image.height,matrix,true)
          bitmap=upright
          if(upright!==image)image.recycle()
          InputImage.fromBitmap(upright,0)
        }
        Tasks.await(recognizer.process(input),30,TimeUnit.SECONDS).text
      } finally {
        recognizer.close()
        bitmap?.recycle()
      }
    }
    // Render one bounded page in memory. No extracted pages remain on disk.
    AsyncFunction("page") { name: String, index: Int ->
      require(Regex("[a-f0-9-]{36}[.]pdf").matches(name))
      val root = requireNotNull(appContext.reactContext).filesDir
      val file = File(File(root, "vault"), name)
      ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
        PdfRenderer(fd).use { document ->
          document.openPage(index).use { page ->
            val scale = 1800.0 / max(page.width, page.height)
            val image = Bitmap.createBitmap(max(1, (page.width * scale).toInt()),
              max(1, (page.height * scale).toInt()), Bitmap.Config.ARGB_8888)
            try {
              image.eraseColor(Color.WHITE)
              page.render(image, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
              val bytes = ByteArrayOutputStream()
              image.compress(Bitmap.CompressFormat.JPEG, 94, bytes)
              mapOf("count" to document.pageCount, "data" to Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP))
            } finally {
              image.recycle()
            }
          }
        }
      }
    }
  }
}
