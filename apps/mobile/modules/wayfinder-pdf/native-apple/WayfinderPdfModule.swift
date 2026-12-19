import ExpoModulesCore
import PDFKit

public class WayfinderPdfModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WayfinderPdf")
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
