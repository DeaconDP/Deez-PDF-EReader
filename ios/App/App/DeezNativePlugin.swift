import Foundation
import UIKit
import Capacitor
#if canImport(WidgetKit)
import WidgetKit
#endif

/// Bridge between the web UI and iOS features: incoming PDFs, open requests from the widget,
/// Siri/Shortcuts and the quick action, and the reading snapshot those features display.
/// JavaScript side: `src/lib/native-bridge.ts`.
@objc(DeezNativePlugin)
public class DeezNativePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DeezNativePlugin"
    public let jsName = "DeezNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getPendingImports", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finishImport", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "takePendingActions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setReadingState", returnType: CAPPluginReturnPromise),
    ]

    private var observers: [NSObjectProtocol] = []

    override public func load() {
        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: IncomingCenter.importsChanged, object: nil, queue: .main) { [weak self] _ in
            self?.notifyListeners("importsAvailable", data: [:])
        })
        observers.append(center.addObserver(forName: IncomingCenter.actionsChanged, object: nil, queue: .main) { [weak self] _ in
            self?.notifyListeners("actionsAvailable", data: [:])
        })
    }

    deinit {
        observers.forEach(NotificationCenter.default.removeObserver)
    }

    @objc func getPendingImports(_ call: CAPPluginCall) {
        DispatchQueue.global(qos: .userInitiated).async {
            let imports = IncomingCenter.shared.pendingImports().map(\.payload)
            let rejected = IncomingCenter.shared.takeRejectedNames()
            call.resolve(["imports": imports, "rejected": rejected])
        }
    }

    @objc func finishImport(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else {
            call.reject("Missing id")
            return
        }
        IncomingCenter.shared.finishImport(id: id)
        call.resolve()
    }

    @objc func takePendingActions(_ call: CAPPluginCall) {
        call.resolve(["actions": IncomingCenter.shared.takeActions().map(\.payload)])
    }

    @objc func setReadingState(_ call: CAPPluginCall) {
        let raw = call.getArray("items", JSObject.self) ?? []
        let items: [ReadingItem] = raw.prefix(20).compactMap { obj in
            guard let id = obj["id"] as? String, !id.isEmpty, let name = obj["name"] as? String else { return nil }
            return ReadingItem(
                id: id,
                name: name,
                page: Self.int(obj["page"]) ?? 1,
                total: Self.int(obj["total"]) ?? 0,
                lastOpened: Self.double(obj["lastOpened"]) ?? 0
            )
        }
        let snapshot = ReadingSnapshot(updatedAt: Date().timeIntervalSince1970 * 1000, items: items)
        DispatchQueue.main.async { Self.updateQuickAction(snapshot.continueItem) }
        if ReadingStore.load().items == snapshot.items {
            call.resolve(["changed": false, "appGroup": ReadingStore.usesAppGroup])
            return
        }
        do {
            try ReadingStore.save(snapshot)
        } catch {
            call.reject("Could not save reading state", nil, error)
            return
        }
        #if canImport(WidgetKit)
        WidgetCenter.shared.reloadTimelines(ofKind: DeezShared.widgetKind)
        #endif
        if #available(iOS 16.0, *) {
            DeezShortcuts.updateAppShortcutParameters()
        }
        call.resolve(["changed": true, "appGroup": ReadingStore.usesAppGroup])
    }

    /// Home Screen long-press menu: "Continue Reading · <title>" when there's something to continue.
    private static func updateQuickAction(_ item: ReadingItem?) {
        guard let item else {
            UIApplication.shared.shortcutItems = []
            return
        }
        UIApplication.shared.shortcutItems = [
            UIApplicationShortcutItem(
                type: IncomingCenter.continueShortcutType,
                localizedTitle: "Continue Reading",
                localizedSubtitle: item.title,
                icon: UIApplicationShortcutIcon(systemImageName: "book"),
                userInfo: nil
            ),
        ]
    }

    private static func int(_ value: Any?) -> Int? {
        if let n = value as? NSNumber { return n.intValue }
        return value as? Int
    }

    private static func double(_ value: Any?) -> Double? {
        if let n = value as? NSNumber { return n.doubleValue }
        return value as? Double
    }
}
