import Foundation

/// One JSON file per collection in Application Support. iCloud and computer backups include them.
struct DiaryFiles {
    static let names: Set<String> = ["days", "foods", "programs", "me"]

    private func url(_ name: String) throws -> URL {
        let folder = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                                 appropriateFor: nil, create: true)
            .appendingPathComponent("Diary", isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder.appendingPathComponent(name + ".json")
    }

    /// Returns nil only when nothing was ever saved. A file that exists but cannot be read throws.
    func load(_ name: String) throws -> String? {
        let file = try url(name)
        guard FileManager.default.fileExists(atPath: file.path) else { return nil }
        return try String(contentsOf: file, encoding: .utf8)
    }

    /// Atomic: an interrupted save leaves the previous file intact.
    func save(_ name: String, _ text: String) throws {
        try Data(text.utf8).write(to: url(name), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
}
