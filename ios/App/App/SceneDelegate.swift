import UIKit
import Capacitor

/// Scene lifecycle (required when building with the iOS 27 SDK; without it the
/// app traps at launch). The window and `BridgeViewController` still come from
/// `Main.storyboard` via `UISceneStoryboardFile` in Info.plist.
///
/// PDFs opened from other apps, `deezpdf://` links (widget, App Intents) and the
/// Home Screen quick action go to `IncomingCenter`; anything else still reaches
/// Capacitor's proxy as before.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard scene is UIWindowScene else { return }
        for context in connectionOptions.urlContexts {
            route(context.url)
        }
        if let activity = connectionOptions.userActivities.first {
            _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: activity, restorationHandler: { _ in })
        }
        if let shortcut = connectionOptions.shortcutItem {
            IncomingCenter.shared.handle(shortcutItem: shortcut)
        }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        for context in URLContexts {
            route(context.url)
        }
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
    }

    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        completionHandler(IncomingCenter.shared.handle(shortcutItem: shortcutItem))
    }

    private func route(_ url: URL) {
        if IncomingCenter.shared.handle(url: url) { return }
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: url, options: [:])
    }
}
