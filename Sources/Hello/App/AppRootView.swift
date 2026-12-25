import SwiftUI

struct AppRootView: View {
    @State private var selectedTab: AppTab = .home

    var body: some View {
        TabView(selection: $selectedTab) {
            tab(.home) {
                HomeScreen()
            }

            tab(.rooms) {
                RoomsScreen()
            }

            tab(.devices) {
                DevicesScreen()
            }

            tab(.settings) {
                SettingsScreen()
            }
        }
    }

    @ViewBuilder
    private func tab<Content: View>(
        _ tab: AppTab,
        @ViewBuilder content: () -> Content
    ) -> some View {
        NavigationStack {
            content()
        }
        .tabItem {
            Label {
                Text(tab.title)
            } icon: {
                Image(systemName: tab.systemImage)
                    .imageScale(.small)
            }
        }
        .tag(tab)
    }
}
