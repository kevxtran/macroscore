import AVFoundation
import UIKit

/// Full-screen camera that returns the first product barcode, or nil when cancelled.
final class ScannerViewController: UIViewController {
    private let session = AVCaptureSession()
    private let queue = DispatchQueue(label: "scanner")
    private let finish: (String?) -> Void
    private let german: Bool
    private var done = false
    private var preview: AVCaptureVideoPreviewLayer?

    init(german: Bool, finish: @escaping (String?) -> Void) {
        self.german = german
        self.finish = finish
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError("Not used") }

    static func allowed() async -> Bool {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: return true
        case .notDetermined: return await AVCaptureDevice.requestAccess(for: .video)
        default: return false
        }
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        let ready = startCamera()

        let label = UILabel()
        if german {
            label.text = ready ? "Richte die Kamera auf den Barcode" : "Die Kamera ist nicht verfügbar"
        } else {
            label.text = ready ? "Point the camera at the barcode" : "The camera is not available"
        }
        label.textColor = .white
        label.font = .preferredFont(forTextStyle: .headline)
        label.textAlignment = .center
        label.numberOfLines = 0

        var style = UIButton.Configuration.filled()
        style.title = german ? "Abbrechen" : "Cancel"
        style.baseBackgroundColor = .white
        style.baseForegroundColor = .black
        style.buttonSize = .large
        let cancel = UIButton(configuration: style, primaryAction: UIAction { [weak self] _ in self?.end(nil) })

        let stack = UIStackView(arrangedSubviews: [label, cancel])
        stack.axis = .vertical
        stack.spacing = 16
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 24),
            stack.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24),
            stack.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -24)
        ])
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        preview?.frame = view.bounds
    }

    private func startCamera() -> Bool {
        // The virtual back camera switches to the macro lens for small, close barcodes.
        let device = AVCaptureDevice.default(.builtInTripleCamera, for: .video, position: .back)
            ?? AVCaptureDevice.default(.builtInDualWideCamera, for: .video, position: .back)
            ?? AVCaptureDevice.default(for: .video)
        guard let device, let input = try? AVCaptureDeviceInput(device: device), session.canAddInput(input) else { return false }
        let output = AVCaptureMetadataOutput()
        session.addInput(input)
        guard session.canAddOutput(output) else { return false }
        session.addOutput(output)
        output.setMetadataObjectsDelegate(self, queue: .main)
        output.metadataObjectTypes = [.ean13, .ean8, .upce, .qr].filter(output.availableMetadataObjectTypes.contains)

        let layer = AVCaptureVideoPreviewLayer(session: session)
        layer.videoGravity = .resizeAspectFill
        view.layer.addSublayer(layer)
        preview = layer
        let session = self.session
        queue.async { session.startRunning() }
        return true
    }

    private func end(_ code: String?) {
        guard !done else { return }
        done = true
        let session = self.session
        queue.async { session.stopRunning() }
        if code != nil { UINotificationFeedbackGenerator().notificationOccurred(.success) }
        dismiss(animated: true) { [finish] in finish(code) }
    }
}

extension ScannerViewController: AVCaptureMetadataOutputObjectsDelegate {
    func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput objects: [AVMetadataObject], from connection: AVCaptureConnection) {
        if let code = (objects.first as? AVMetadataMachineReadableCodeObject)?.stringValue { end(code) }
    }
}
