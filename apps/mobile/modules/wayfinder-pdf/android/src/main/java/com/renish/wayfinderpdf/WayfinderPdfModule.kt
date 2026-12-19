package com.renish.wayfinderpdf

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
