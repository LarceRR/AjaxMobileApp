#if canImport(UIKit)
import RealityKit
import UIKit
import simd

private struct FloorPlanBoxMeshBuilder {
    private static let faces: [(normal: SIMD3<Float>, corners: [SIMD3<Float>])] = [
        (SIMD3<Float>(0, 0, 1), [
            SIMD3<Float>(-1, -1, 1),
            SIMD3<Float>(1, -1, 1),
            SIMD3<Float>(1, 1, 1),
            SIMD3<Float>(-1, 1, 1)
        ]),
        (SIMD3<Float>(0, 0, -1), [
            SIMD3<Float>(1, -1, -1),
            SIMD3<Float>(-1, -1, -1),
            SIMD3<Float>(-1, 1, -1),
            SIMD3<Float>(1, 1, -1)
        ]),
        (SIMD3<Float>(1, 0, 0), [
            SIMD3<Float>(1, -1, 1),
            SIMD3<Float>(1, -1, -1),
            SIMD3<Float>(1, 1, -1),
            SIMD3<Float>(1, 1, 1)
        ]),
        (SIMD3<Float>(-1, 0, 0), [
            SIMD3<Float>(-1, -1, -1),
            SIMD3<Float>(-1, -1, 1),
            SIMD3<Float>(-1, 1, 1),
            SIMD3<Float>(-1, 1, -1)
        ]),
        (SIMD3<Float>(0, 1, 0), [
            SIMD3<Float>(-1, 1, 1),
            SIMD3<Float>(1, 1, 1),
            SIMD3<Float>(1, 1, -1),
            SIMD3<Float>(-1, 1, -1)
        ]),
        (SIMD3<Float>(0, -1, 0), [
            SIMD3<Float>(-1, -1, -1),
            SIMD3<Float>(1, -1, -1),
            SIMD3<Float>(1, -1, 1),
            SIMD3<Float>(-1, -1, 1)
        ])
    ]

    private(set) var positions: [SIMD3<Float>]
    private(set) var normals: [SIMD3<Float>]
    private(set) var indices: [UInt32]

    init(expectedBoxCount: Int = 0) {
        let boxCount = max(0, expectedBoxCount)
        positions = []
        normals = []
        indices = []
        positions.reserveCapacity(boxCount * 24)
        normals.reserveCapacity(boxCount * 24)
        indices.reserveCapacity(boxCount * 36)
    }

    var isEmpty: Bool { indices.isEmpty }

    mutating func appendBox(
        center: SIMD3<Float>,
        size: SIMD3<Float>,
        rotation: simd_quatf
    ) {
        let halfSize = size * 0.5

        for face in Self.faces {
            let firstIndex = UInt32(positions.count)
            let transformedNormal = rotation.act(face.normal)

            for unitCorner in face.corners {
                let corner = unitCorner * halfSize
                positions.append(center + rotation.act(corner))
                normals.append(transformedNormal)
            }

            indices.append(contentsOf: [
                firstIndex, firstIndex + 1, firstIndex + 2,
                firstIndex, firstIndex + 2, firstIndex + 3
            ])
        }
    }

    func makeMesh(name: String) throws -> MeshResource? {
        guard !isEmpty else { return nil }

        var descriptor = MeshDescriptor(name: name)
        descriptor.positions = MeshBuffers.Positions(positions)
        descriptor.normals = MeshBuffers.Normals(normals)
        descriptor.primitives = .triangles(indices)
        return try MeshResource.generate(from: [descriptor])
    }
}

private enum FloorPlanDiscMeshBuilder {
    static func makeMesh() throws -> MeshResource {
        let segmentCount = 32
        var positions: [SIMD3<Float>] = [.zero]
        var normals: [SIMD3<Float>] = [SIMD3<Float>(0, 1, 0)]
        var indices: [UInt32] = []

        positions.reserveCapacity(segmentCount + 1)
        normals.reserveCapacity(segmentCount + 1)
        indices.reserveCapacity(segmentCount * 3)

        for index in 0..<segmentCount {
            let angle = 2 * Float.pi * Float(index) / Float(segmentCount)
            positions.append(SIMD3<Float>(cos(angle), 0, sin(angle)))
            normals.append(SIMD3<Float>(0, 1, 0))
        }

        for index in 0..<segmentCount {
            let current = UInt32(index + 1)
            let next = UInt32((index + 1) % segmentCount + 1)
            indices.append(contentsOf: [0, next, current])
        }

        var descriptor = MeshDescriptor(name: "floor-plan-flat-point")
        descriptor.positions = MeshBuffers.Positions(positions)
        descriptor.normals = MeshBuffers.Normals(normals)
        descriptor.primitives = .triangles(indices)
        return try MeshResource.generate(from: [descriptor])
    }
}

@MainActor
final class HomeFloorPlanSceneController {
    private let rootEntity = Entity()
    private let floorGroup = Entity()
    private let wallGroup = Entity()
    private let outlineGroup = Entity()

    private var cameraEntity: Entity?
    private var roomFloorHighlights: [Int: ModelEntity] = [:]
    private var roomMarkerDiscs: [Int: ModelEntity] = [:]
    private var roomOutlineGroups: [Int: Entity] = [:]
    private var selectedRoomID: Int?
    private var pendingRoomID: Int? = FloorPlanGeometry.defaultSelectedRoomID
    private var roomSelectionReady = false
    private var sceneIsAttached = false
    private var floorAnimation: AnimationPlaybackController?
    private var wallAnimation: AnimationPlaybackController?
    private var outlineAnimation: AnimationPlaybackController?
    private var introAnimationTask: Task<Void, Never>?
    private var lastAspectRatio: Float?

    private var cameraAzimuth: Float = -0.12
    private var cameraElevation: Float = 58 * .pi / 180
    private var cameraDistance: Float = 44
    private var baseCameraDistance: Float = 44
    private var zoomScale: Float = 1
    private let cameraTarget = SIMD3<Float>(0, 0.30, 0)

    private static let unitBoxMesh = MeshResource.generateBox(size: 1)
    private static let unitPlaneMesh = MeshResource.generatePlane(width: 1, depth: 1)
    private static let unitDiscMesh = try? FloorPlanDiscMeshBuilder.makeMesh()
    private static let floorHitTestShape = ShapeResource.generateBox(
        size: SIMD3<Float>(repeating: 1)
    )

    private let inactiveRoomMaterial = HomeFloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.085, green: 0.12, blue: 0.112, alpha: 1),
        emission: UIColor(red: 0.02, green: 0.12, blue: 0.085, alpha: 1),
        emissionIntensity: 0.22
    )
    private let activeRoomMaterial = HomeFloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.13, green: 0.30, blue: 0.235, alpha: 1),
        emission: UIColor(red: 0.08, green: 0.72, blue: 0.46, alpha: 1),
        emissionIntensity: 0.48
    )
    private let wallMaterial = HomeFloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.16, green: 0.185, blue: 0.19, alpha: 1),
        opacity: 0.96
    )
    private let wallTopMaterial = HomeFloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.29, green: 0.32, blue: 0.325, alpha: 1)
    )
    private let cornerMaterial = HomeFloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.22, green: 0.245, blue: 0.25, alpha: 1)
    )
    private let gridMaterial = HomeFloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.035, green: 0.09, blue: 0.072, alpha: 1),
        emission: UIColor(red: 0.025, green: 0.14, blue: 0.095, alpha: 1),
        emissionIntensity: 0.12
    )
    private let faceGlowMaterial = HomeFloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.06, green: 0.78, blue: 0.49, alpha: 1),
        opacity: 0.17,
        emission: UIColor(red: 0.04, green: 0.92, blue: 0.58, alpha: 1),
        emissionIntensity: 1.1
    )
    private let edgeHaloMaterial = HomeFloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.01, green: 0.70, blue: 0.46, alpha: 1),
        opacity: 0.075,
        emission: UIColor(red: 0.01, green: 0.82, blue: 0.53, alpha: 1),
        emissionIntensity: 2.0
    )
    private let edgeMidMaterial = HomeFloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.02, green: 0.82, blue: 0.54, alpha: 1),
        opacity: 0.24,
        emission: UIColor(red: 0.02, green: 0.9, blue: 0.61, alpha: 1),
        emissionIntensity: 2.8
    )
    private let edgeCoreMaterial = HomeFloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.48, green: 1, blue: 0.78, alpha: 1),
        opacity: 0.82,
        emission: UIColor(red: 0.48, green: 1, blue: 0.78, alpha: 1),
        emissionIntensity: 3.4
    )
    private let whiteMarkerMaterial = HomeFloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.92, green: 1, blue: 0.97, alpha: 1),
        emission: UIColor(red: 0.82, green: 1, blue: 0.92, alpha: 1),
        emissionIntensity: 1.8
    )
    private let roomMarkerMaterial = HomeFloorPlanSceneController.makeMaterial(
        color: UIColor(red: 0.85, green: 0.66, blue: 0.22, alpha: 1),
        emission: UIColor(red: 0.6, green: 0.35, blue: 0.04, alpha: 1),
        emissionIntensity: 0.32
    )
    private let selectedRoomMarkerMaterial = HomeFloorPlanSceneController.makeMaterial(
        color: UIColor(red: 1, green: 0.82, blue: 0.35, alpha: 1),
        emission: UIColor(red: 1, green: 0.64, blue: 0.12, alpha: 1),
        emissionIntensity: 1.0
    )

    private var hasInstalledScene = false

    func install(in arView: ARView) {
        let shouldBuildScene = !hasInstalledScene
        sceneIsAttached = true

        if shouldBuildScene {
            buildGround()
            buildRoomSurfaces()
            buildCornerMarkers()
            buildRoomMarkers()
            buildCameraAndLighting()

            rootEntity.addChild(floorGroup)
            rootEntity.addChild(wallGroup)
            rootEntity.addChild(outlineGroup)
            hasInstalledScene = true
        }

        rootEntity.removeFromParent()
        let anchor = AnchorEntity(world: .zero)
        anchor.addChild(rootEntity)
        arView.scene.addAnchor(anchor)

        if shouldBuildScene {
            animateIntro()
        }

        updateCamera()
    }

    func updateViewport(aspectRatio: Float) {
        guard aspectRatio.isFinite,
              aspectRatio > 0,
              lastAspectRatio.map({ abs($0 - aspectRatio) > 0.001 }) ?? true else {
            return
        }
        lastAspectRatio = aspectRatio

        let tangent = tan(16 * Float.pi / 180)
        let halfWidth = (
            abs(cos(cameraAzimuth)) * FloorPlanGeometry.sceneWidth
            + abs(sin(cameraAzimuth)) * FloorPlanGeometry.sceneDepth
        ) / 2
        let halfHeight = (
            sin(cameraElevation) * (
                abs(sin(cameraAzimuth)) * FloorPlanGeometry.sceneWidth
                + abs(cos(cameraAzimuth)) * FloorPlanGeometry.sceneDepth
            )
            + cos(cameraElevation) * FloorPlanGeometry.wallHeight
        ) / 2

        let horizontalFit = halfWidth / (tangent * aspectRatio)
        let verticalFit = halfHeight / tangent
        baseCameraDistance = min(max(max(horizontalFit, verticalFit) * 1.12, 22), 82)
        cameraDistance = min(max(baseCameraDistance * zoomScale, 22), 82)
        updateCamera()
    }

    func orbit(horizontal: Float, vertical: Float) {
        cameraAzimuth -= horizontal * 0.006
        cameraElevation = min(
            max(cameraElevation + vertical * 0.006, 0.16),
            1.43
        )
        updateCamera()
    }

    func zoom(by magnification: Float) {
        guard magnification.isFinite, magnification > 0 else { return }
        cameraDistance = min(max(cameraDistance / magnification, 22), 82)
        zoomScale = cameraDistance / baseCameraDistance
        updateCamera()
    }

    func resetCamera() {
        cameraAzimuth = -0.12
        cameraElevation = 58 * .pi / 180
        zoomScale = 1
        cameraDistance = baseCameraDistance
        updateCamera()
    }

    func selectRoom(named entityName: String) {
        let prefix = "floor-room-"
        guard entityName.hasPrefix(prefix),
              let id = Int(entityName.dropFirst(prefix.count)) else {
            return
        }
        selectRoom(id: id)
    }

    func stopAnimations() {
        sceneIsAttached = false

        floorAnimation?.stop()
        wallAnimation?.stop()
        outlineAnimation?.stop()
        floorAnimation = nil
        wallAnimation = nil
        outlineAnimation = nil

        floorGroup.scale = SIMD3<Float>(repeating: 1)
        wallGroup.scale = SIMD3<Float>(repeating: 1)
        outlineGroup.scale = SIMD3<Float>(repeating: 1)
    }

    private func buildGround() {
        let ground = ModelEntity(
            mesh: Self.unitPlaneMesh,
            materials: [Self.makeMaterial(
                color: UIColor(red: 0.025, green: 0.035, blue: 0.036, alpha: 1)
            )]
        )
        ground.name = "ground-plane"
        ground.position = SIMD3<Float>(0, -0.23, 0)
        ground.scale = SIMD3<Float>(80, 1, 80)
        floorGroup.addChild(ground)

        // Keep the original 61-by-61 floor grid, but render it as one mesh.
        var gridMesh = FloorPlanBoxMeshBuilder(expectedBoxCount: 122)
        let identity = simd_quatf(angle: 0, axis: SIMD3<Float>(0, 1, 0))

        for index in -30...30 {
            let offset = Float(index) * 1.5

            gridMesh.appendBox(
                center: SIMD3<Float>(0, -0.225, offset),
                size: SIMD3<Float>(80, 0.004, 0.008),
                rotation: identity
            )
            gridMesh.appendBox(
                center: SIMD3<Float>(offset, -0.225, 0),
                size: SIMD3<Float>(0.008, 0.004, 80),
                rotation: identity
            )
        }

        addMesh(
            gridMesh,
            name: "ground-grid",
            material: gridMaterial,
            to: floorGroup
        )
    }

    private func buildRoomSurfaces() {
        // All room floor tiles share one render mesh. Separate lightweight
        // collision-only entities retain room picking without extra draw calls.
        var floorMesh = FloorPlanBoxMeshBuilder(
            expectedBoxCount: FloorPlanGeometry.rooms.count
        )

        for room in FloorPlanGeometry.rooms {
            let center = room.center
            let identity = simd_quatf(angle: 0, axis: SIMD3<Float>(0, 1, 0))

            floorMesh.appendBox(
                center: SIMD3<Float>(center.x, 0.014, center.z),
                size: SIMD3<Float>(room.width, 0.018, room.depth),
                rotation: identity
            )

            let hitTarget = Entity()
            hitTarget.name = "floor-room-\(room.id)"
            hitTarget.position = SIMD3<Float>(center.x, 0.018, center.z)
            hitTarget.scale = SIMD3<Float>(room.width, 0.08, room.depth)
            hitTarget.components.set(
                CollisionComponent(shapes: [Self.floorHitTestShape])
            )
            floorGroup.addChild(hitTarget)

            let highlight = ModelEntity(
                mesh: Self.unitPlaneMesh,
                materials: [activeRoomMaterial]
            )
            highlight.name = "selected-floor-room-\(room.id)"
            highlight.position = SIMD3<Float>(center.x, 0.025, center.z)
            highlight.scale = SIMD3<Float>(room.width, 1, room.depth)
            highlight.isEnabled = false
            roomFloorHighlights[room.id] = highlight
            floorGroup.addChild(highlight)
        }

        addMesh(
            floorMesh,
            name: "room-floors-batched",
            material: inactiveRoomMaterial,
            to: floorGroup
        )
    }

    private func buildWalls() {
        let height = FloorPlanGeometry.wallHeight
        let thickness = FloorPlanGeometry.wallThickness

        let endpoints = Set(FloorPlanGeometry.wallSegments.flatMap {
            [$0.start, $0.end]
        })

        var wallMesh = FloorPlanBoxMeshBuilder(
            expectedBoxCount: FloorPlanGeometry.wallSegments.count
        )
        var topMesh = FloorPlanBoxMeshBuilder(
            expectedBoxCount: FloorPlanGeometry.wallSegments.count
        )
        var jointMesh = FloorPlanBoxMeshBuilder(expectedBoxCount: endpoints.count)

        for segment in FloorPlanGeometry.wallSegments where segment.length > 0.001 {
            appendBar(
                to: &wallMesh,
                segment: segment,
                height: height,
                thickness: thickness,
                centerY: height / 2
            )
            appendBar(
                to: &topMesh,
                segment: segment,
                height: 0.022,
                thickness: thickness + 0.008,
                centerY: height + 0.011
            )
        }

        for point in endpoints {
            jointMesh.appendBox(
                center: SIMD3<Float>(point.x, height / 2, point.z),
                size: SIMD3<Float>(0.045, height, 0.045),
                rotation: simd_quatf(angle: 0, axis: SIMD3<Float>(0, 1, 0))
            )
        }

        addMesh(wallMesh, name: "walls-batched", material: wallMaterial, to: wallGroup)
        addMesh(topMesh, name: "wall-tops-batched", material: wallTopMaterial, to: wallGroup)
        addMesh(jointMesh, name: "wall-joints-batched", material: cornerMaterial, to: wallGroup)
    }

    private func buildCornerMarkers() {
        // The reference uses small white plan-view points, not green halos.
        for (index, point) in FloorPlanGeometry.outerCorners.enumerated() {
            floorGroup.addChild(makeDisc(
                name: "corner-point-\(index)",
                radius: 0.027,
                position: SIMD3<Float>(point.x, 0.043, point.z),
                material: whiteMarkerMaterial
            ))
        }
    }

    private func buildRoomMarkers() {
        for room in FloorPlanGeometry.rooms {
            let center = room.center
            let marker = makeDisc(
                name: "room-number-marker-\(room.id + 1)",
                radius: 0.125,
                position: SIMD3<Float>(center.x, 0.047, center.z),
                material: roomMarkerMaterial
            )

            let textMesh = MeshResource.generateText(
                String(room.id + 1),
                extrusionDepth: 0.001,
                font: .systemFont(ofSize: 0.15, weight: .bold),
                containerFrame: CGRect(x: -0.10, y: -0.10, width: 0.20, height: 0.20),
                alignment: .center,
                lineBreakMode: .byClipping
            )
            let label = ModelEntity(mesh: textMesh, materials: [whiteMarkerMaterial])
            label.name = "room-number-label-\(room.id + 1)"
            label.orientation = simd_quatf(
                angle: -.pi / 2,
                axis: SIMD3<Float>(1, 0, 0)
            )
            label.position = SIMD3<Float>(center.x, 0.054, center.z)
            floorGroup.addChild(marker)
            floorGroup.addChild(label)
            roomMarkerDiscs[room.id] = marker
        }
    }

    private func buildCameraAndLighting() {
        let camera = Entity()
        var cameraComponent = PerspectiveCameraComponent()
        cameraComponent.fieldOfViewInDegrees = 32
        camera.components.set(cameraComponent)
        rootEntity.addChild(camera)
        cameraEntity = camera

        let light = Entity()
        light.components.set(
            DirectionalLightComponent(color: .white, intensity: 1_900)
        )
        light.look(
            at: SIMD3<Float>(0, 0, 0),
            from: SIMD3<Float>(-7, 12, 9),
            relativeTo: rootEntity
        )
        rootEntity.addChild(light)
    }

    private func prepareRoomOutlines() async {
        for room in FloorPlanGeometry.rooms {
            if Task.isCancelled { return }

            let group = buildRoomOutline(for: room)
            group.isEnabled = false

            // Yield between rooms so the floor animation and touch events can render.
            do {
                try await Task.sleep(for: .milliseconds(16))
            } catch {
                return
            }
        }

        roomSelectionReady = true
        let roomID = pendingRoomID ?? FloorPlanGeometry.defaultSelectedRoomID
        pendingRoomID = nil
        selectedRoomID = nil
        selectRoom(id: roomID)
    }

    private func selectRoom(id: Int) {
        guard FloorPlanGeometry.rooms.contains(where: { $0.id == id }) else {
            return
        }

        guard roomSelectionReady else {
            pendingRoomID = id
            return
        }

        guard selectedRoomID != id else { return }
        selectedRoomID = id

        for (roomID, highlight) in roomFloorHighlights {
            highlight.isEnabled = roomID == id
        }

        for (roomID, marker) in roomMarkerDiscs {
            marker.model?.materials = [
                roomID == id ? selectedRoomMarkerMaterial : roomMarkerMaterial
            ]
        }

        for (roomID, outline) in roomOutlineGroups {
            outline.isEnabled = roomID == id
        }
    }

    private func buildRoomOutline(for room: FloorPlanRoom) -> Entity {
        let boundarySegments = FloorPlanGeometry.boundarySegments(for: room)
        var faceMesh = FloorPlanBoxMeshBuilder(
            expectedBoxCount: boundarySegments.count
        )
        var haloMesh = FloorPlanBoxMeshBuilder(
            expectedBoxCount: boundarySegments.count * 2 + room.points.count
        )
        var midMesh = FloorPlanBoxMeshBuilder(
            expectedBoxCount: boundarySegments.count * 2
        )
        var coreMesh = FloorPlanBoxMeshBuilder(
            expectedBoxCount: boundarySegments.count * 2 + room.points.count
        )

        let thickness = FloorPlanGeometry.wallThickness
        let upperGlowY = FloorPlanGeometry.wallHeight + 0.01
        let lowerGlowY: Float = 0.03

        for segment in boundarySegments {
            appendBar(
                to: &faceMesh,
                segment: segment,
                height: FloorPlanGeometry.wallHeight,
                thickness: thickness + 0.012,
                centerY: FloorPlanGeometry.wallHeight / 2
            )

            for centerY in [upperGlowY, lowerGlowY] {
                appendBar(
                    to: &haloMesh,
                    segment: segment,
                    height: 0.09,
                    thickness: thickness + 0.13,
                    centerY: centerY
                )
                appendBar(
                    to: &midMesh,
                    segment: segment,
                    height: 0.04,
                    thickness: thickness + 0.04,
                    centerY: centerY
                )
                appendBar(
                    to: &coreMesh,
                    segment: segment,
                    height: 0.018,
                    thickness: 0.024,
                    centerY: centerY
                )
            }
        }

        let identity = simd_quatf(angle: 0, axis: SIMD3<Float>(0, 1, 0))
        for point in room.points {
            haloMesh.appendBox(
                center: SIMD3<Float>(point.x, 0.022, point.z),
                size: SIMD3<Float>(thickness + 0.08, 0.022, thickness + 0.08),
                rotation: identity
            )
            coreMesh.appendBox(
                center: SIMD3<Float>(point.x, 0.022, point.z),
                size: SIMD3<Float>(0.024, 0.022, 0.024),
                rotation: identity
            )
        }

        let group = Entity()
        group.name = "room-outline-\(room.id)"
        addMesh(faceMesh, name: "room-face-glow-\(room.id)", material: faceGlowMaterial, to: group)
        addMesh(haloMesh, name: "room-edge-halo-\(room.id)", material: edgeHaloMaterial, to: group)
        addMesh(midMesh, name: "room-edge-mid-\(room.id)", material: edgeMidMaterial, to: group)
        addMesh(coreMesh, name: "room-edge-core-\(room.id)", material: edgeCoreMaterial, to: group)

        outlineGroup.addChild(group)
        roomOutlineGroups[room.id] = group
        return group
    }

    private func appendBar(
        to builder: inout FloorPlanBoxMeshBuilder,
        segment: FloorPlanSegment,
        height: Float,
        thickness: Float,
        centerY: Float
    ) {
        let angle = -atan2(
            segment.end.z - segment.start.z,
            segment.end.x - segment.start.x
        )
        let rotation = simd_quatf(
            angle: angle,
            axis: SIMD3<Float>(0, 1, 0)
        )
        let center = SIMD3<Float>(
            (segment.start.x + segment.end.x) / 2,
            centerY,
            (segment.start.z + segment.end.z) / 2
        )

        builder.appendBox(
            center: center,
            size: SIMD3<Float>(segment.length, height, thickness),
            rotation: rotation
        )
    }

    private func addMesh(
        _ builder: FloorPlanBoxMeshBuilder,
        name: String,
        material: PhysicallyBasedMaterial,
        to parent: Entity
    ) {
        do {
            guard let mesh = try builder.makeMesh(name: name) else { return }
            let entity = ModelEntity(mesh: mesh, materials: [material])
            entity.name = name
            parent.addChild(entity)
        } catch {
            assertionFailure("Failed to generate RealityKit mesh \(name): \(error)")
        }
    }

    private func makeBox(
        name: String,
        size: SIMD3<Float>,
        position: SIMD3<Float>,
        material: PhysicallyBasedMaterial
    ) -> ModelEntity {
        let entity = ModelEntity(
            mesh: Self.unitBoxMesh,
            materials: [material]
        )
        entity.name = name
        entity.position = position
        entity.scale = size
        return entity
    }

    private func makeDisc(
        name: String,
        radius: Float,
        position: SIMD3<Float>,
        material: PhysicallyBasedMaterial
    ) -> ModelEntity {
        let entity = ModelEntity(
            mesh: Self.unitDiscMesh ?? Self.unitPlaneMesh,
            materials: [material]
        )
        entity.name = name
        entity.position = position
        entity.scale = SIMD3<Float>(radius * 2, 0.008, radius * 2)
        return entity
    }

    private func updateCamera() {
        guard let cameraEntity else { return }

        let horizontalRadius = cameraDistance * cos(cameraElevation)
        let cameraPosition = SIMD3<Float>(
            sin(cameraAzimuth) * horizontalRadius,
            sin(cameraElevation) * cameraDistance + cameraTarget.y,
            cos(cameraAzimuth) * horizontalRadius
        )
        cameraEntity.look(
            at: cameraTarget,
            from: cameraPosition,
            relativeTo: rootEntity
        )
    }

    private func animateIntro() {
        floorGroup.scale = SIMD3<Float>(0.001, 1, 0.001)
        wallGroup.scale = SIMD3<Float>(1, 0.001, 1)
        outlineGroup.scale = SIMD3<Float>(1, 0.001, 1)

        var floorTarget = floorGroup.transform
        floorTarget.scale = SIMD3<Float>(repeating: 1)
        floorAnimation = floorGroup.move(
            to: floorTarget,
            relativeTo: rootEntity,
            duration: 0.82,
            timingFunction: .easeOut
        )

        // Let the floor reach the screen first; walls and the selected outline
        // then rise from it. This is one scheduled phase transition, not a frame loop.
        introAnimationTask = Task { @MainActor [weak self] in
            do {
                try await Task.sleep(for: .milliseconds(240))
            } catch {
                return
            }

            guard let self else { return }
            self.buildWalls()
            await self.prepareRoomOutlines()

            if self.sceneIsAttached {
                self.animateWallRise()
            } else {
                self.wallGroup.scale = SIMD3<Float>(repeating: 1)
                self.outlineGroup.scale = SIMD3<Float>(repeating: 1)
            }

            self.introAnimationTask = nil
        }
    }

    private func animateWallRise() {
        wallGroup.scale = SIMD3<Float>(1, 0.001, 1)
        outlineGroup.scale = SIMD3<Float>(1, 0.001, 1)

        var wallTarget = wallGroup.transform
        wallTarget.scale = SIMD3<Float>(repeating: 1)
        wallAnimation = wallGroup.move(
            to: wallTarget,
            relativeTo: rootEntity,
            duration: 1.12,
            timingFunction: .easeOut
        )

        var outlineTarget = outlineGroup.transform
        outlineTarget.scale = SIMD3<Float>(repeating: 1)
        outlineAnimation = outlineGroup.move(
            to: outlineTarget,
            relativeTo: rootEntity,
            duration: 1.12,
            timingFunction: .easeOut
        )
    }

    private static func makeMaterial(
        color: UIColor,
        opacity: Float = 1,
        emission: UIColor? = nil,
        emissionIntensity: Float = 0
    ) -> PhysicallyBasedMaterial {
        var material = PhysicallyBasedMaterial()
        material.baseColor = .init(tint: color)
        material.roughness = .init(floatLiteral: 0.7)
        material.metallic = .init(floatLiteral: 0)

        if opacity < 1 {
            material.blending = .transparent(
                opacity: .init(floatLiteral: opacity)
            )
        }

        if let emission {
            material.emissiveColor = .init(color: emission)
            material.emissiveIntensity = emissionIntensity
        }

        return material
    }
}

#endif
