import SwiftUI

struct HomeScreen: View {
    #if canImport(UIKit)
    @State private var sceneController = HomeFloorPlanSceneController()
    #endif

    var body: some View {
        #if canImport(UIKit)
        GeometryReader { geometry in
            HomeFloorPlanSceneView(
                controller: sceneController,
                aspectRatio: Float(
                    geometry.size.width / max(geometry.size.height, 1)
                )
            )
            .frame(width: geometry.size.width, height: geometry.size.height)
        }
        .background(Color.black)
        .ignoresSafeArea(.container, edges: .all)
        .toolbar(.hidden, for: .navigationBar)
        .toolbarBackground(.hidden, for: .tabBar)
        #else
        Text("Дом")
            .font(.largeTitle.weight(.semibold))
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .padding()
        #endif
    }
}
