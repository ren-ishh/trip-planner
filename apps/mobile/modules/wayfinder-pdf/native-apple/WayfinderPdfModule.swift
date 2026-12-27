import ExpoModulesCore
import PDFKit
import Vision
import UIKit
import ImageIO

public class WayfinderPdfModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WayfinderPdf")
    AsyncFunction("recognize") { (name: String) throws -> String in
      guard name.range(of: "^[a-f0-9-]{36}[.](pdf|jpg|png)$", options: .regularExpression) != nil,
            let root = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first
      else { throw CocoaError(.fileReadCorruptFile) }
      let url = root.appendingPathComponent("vault").appendingPathComponent(name)
      let image: CGImage
      if name.hasSuffix(".pdf") {
        guard let page = PDFDocument(url: url)?.page(at: 0),
              let rendered = page.thumbnail(of: CGSize(width: 1500, height: 1800), for: .cropBox).cgImage
        else { throw CocoaError(.fileReadCorruptFile) }
        image = rendered
      } else {
        guard let source = CGImageSourceCreateWithURL(url as CFURL,nil),
              let rendered = CGImageSourceCreateThumbnailAtIndex(source,0,[
                kCGImageSourceCreateThumbnailFromImageAlways:true,
                kCGImageSourceCreateThumbnailWithTransform:true,
                kCGImageSourceThumbnailMaxPixelSize:2400
              ] as CFDictionary)
        else { throw CocoaError(.fileReadCorruptFile) }
        image = rendered
      }
      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      request.recognitionLanguages = ["en-US"]
      try VNImageRequestHandler(cgImage:image).perform([request])
      return (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator:"\n")
    }
    AsyncFunction("page") { (name: String, index: Int) throws -> [String: Any] in
      guard name.range(of: "^[a-f0-9-]{36}[.]pdf$", options: .regularExpression) != nil,
            let root = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first,
            let document = PDFDocument(url: root.appendingPathComponent("vault").appendingPathComponent(name)),
            index >= 0, index < document.pageCount, let page = document.page(at: index),
            let bytes = page.thumbnail(of: CGSize(width: 1500, height: 1800), for: .cropBox)
              .jpegData(compressionQuality: 0.94) else { throw CocoaError(.fileReadCorruptFile) }
      return ["count": document.pageCount, "data": bytes.base64EncodedString()]
    }
  }
}
