// Static same-origin modules; no network delivery of the ticket or recognized text.
import './tesseract.min.js';
async function decodePdf(blob){
  const pdfjs=await import('./pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc='/ocr/pdf.worker.mjs';
  const documentTask=pdfjs.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false,useSystemFonts:true,disableFontFace:true,enableXfa:false});
  try{
    const pdf=await documentTask.promise;
    const page=await pdf.getPage(1);
    const original=page.getViewport({scale:1});
    const viewport=page.getViewport({scale:Math.min(3,1800/Math.max(original.width,original.height))});
    const canvas=document.createElement('canvas');
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    await page.render({canvas,canvasContext:canvas.getContext('2d'),viewport}).promise;
    return canvas;
  }finally{await documentTask.destroy();}
}
window.wayfinderOcr=async blob=>{
  let input;
  if(blob.type==='application/pdf')input=await decodePdf(blob);
  else {
    const image=await createImageBitmap(blob);
    try {
      const scale=Math.min(1,2400/Math.max(image.width,image.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(image.width*scale));
      canvas.height=Math.max(1,Math.round(image.height*scale));
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      input=canvas;
    }finally{image.close();}
  }
  const worker=await window.Tesseract.createWorker('eng',1,{workerPath:'/ocr/worker.min.js',corePath:'/ocr/tesseract-core-lstm.wasm.js',langPath:'/ocr',workerBlobURL:false,cacheMethod:'none'});
  try{return (await worker.recognize(input)).data.text;}finally{await worker.terminate();}
};
