import UIKit
import WebKit

/// Shows the bundled web interface and gives it storage, sharing and barcode scanning.
final class DiaryViewController: UIViewController {
    private let files = DiaryFiles()
    private var web: WKWebView!

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        let green = UIColor { traits in
            traits.userInterfaceStyle == .dark
                ? UIColor(red: 15 / 255, green: 42 / 255, blue: 32 / 255, alpha: 1)
                : UIColor(red: 20 / 255, green: 56 / 255, blue: 43 / 255, alpha: 1)
        }
        view.backgroundColor = green

        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(WebFiles(), forURLScheme: WebFiles.scheme)
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "plate")
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.isOpaque = false
        web.backgroundColor = green
        web.scrollView.backgroundColor = green
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.scrollView.keyboardDismissMode = .interactive
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            web.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        web.load(URLRequest(url: WebFiles.start))
    }

    // MARK: Actions requested by the page

    private func share(name: String, text: String) throws {
        let file = FileManager.default.temporaryDirectory.appendingPathComponent((name as NSString).lastPathComponent)
        try Data(text.utf8).write(to: file, options: .atomic)
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        present(sheet, animated: true)
    }

    private func scan(german: Bool) async throws -> String? {
        guard presentedViewController == nil else { return nil }
        guard await ScannerViewController.allowed() else {
            throw Problem(german ? "Der Kamerazugriff ist aus. Schalte ihn in den Einstellungen unter Apps, MacroScore ein."
                                 : "Camera access is off. Turn it on in Settings, under Apps, MacroScore.")
        }
        return await withCheckedContinuation { done in
            let scanner = ScannerViewController(german: german) { done.resume(returning: $0) }
            scanner.modalPresentationStyle = .fullScreen
            present(scanner, animated: true)
        }
    }

    /// Looks a barcode up in Open Food Facts. Only the barcode is sent.
    private func product(code: String) async throws -> String {
        guard (6...14).contains(code.count), code.allSatisfy({ $0.isASCII && $0.isNumber }),
              let url = URL(string: "https://world.openfoodfacts.org/api/v2/product/\(code).json?fields=product_name,brands,serving_quantity,nutriments")
        else { throw Problem("That barcode is not a product code.") }
        var request = URLRequest(url: url, timeoutInterval: 12)
        request.setValue("MacroScore/1.0 (personal iOS app)", forHTTPHeaderField: "User-Agent")
        let (data, response) = try await URLSession.shared.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status == 404 { return "{}" }
        guard status == 200, let text = String(data: data, encoding: .utf8) else { throw Problem("The lookup failed.") }
        return text
    }
}

struct Problem: LocalizedError {
    let errorDescription: String?
    init(_ text: String) { errorDescription = text }
}

extension DiaryViewController: WKScriptMessageHandlerWithReply {
    /// The page awaits the first value, or sees the second as an error.
    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol == WebFiles.scheme,
              let body = message.body as? [String: Any], let op = body["op"] as? String else {
            return (nil, "Unknown request")
        }
        let name = body["name"] as? String ?? "", text = body["text"] as? String ?? ""
        do {
            switch op {
            case "load" where DiaryFiles.names.contains(name):
                if let saved = try files.load(name) { return (saved, nil) }
                return (NSNull(), nil)
            case "save" where DiaryFiles.names.contains(name):
                try files.save(name, text)
                return (true, nil)
            case "share":
                try share(name: name, text: text)
                return (true, nil)
            case "scan":
                if let code = try await scan(german: body["lang"] as? String == "de") { return (code, nil) }
                return (NSNull(), nil)
            case "product":
                return (try await product(code: body["code"] as? String ?? ""), nil)
            default:
                return (nil, "Unknown request")
            }
        } catch {
            return (nil, error.localizedDescription)
        }
    }
}

extension DiaryViewController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        action.request.url?.scheme == WebFiles.scheme ? .allow : .cancel
    }

    /// iOS may stop the page's process in the background. The diary is already on disk.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.load(URLRequest(url: WebFiles.start))
    }
}
