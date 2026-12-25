import Foundation

struct FloorPlanPoint: Hashable, Sendable {
    let x: Float
    let z: Float
}

struct FloorPlanSegment: Hashable, Sendable {
    let start: FloorPlanPoint
    let end: FloorPlanPoint

    var length: Float {
        hypot(end.x - start.x, end.z - start.z)
    }
}

struct FloorPlanRoom: Identifiable, Hashable, Sendable {
    let id: Int
    let points: [FloorPlanPoint]

    var center: FloorPlanPoint {
        let total = points.reduce(into: SIMD2<Float>.zero) { result, point in
            result += SIMD2<Float>(point.x, point.z)
        }
        let count = Float(points.count)
        return FloorPlanPoint(x: total.x / count, z: total.y / count)
    }

    var width: Float {
        (points.map(\.x).max() ?? 0) - (points.map(\.x).min() ?? 0)
    }

    var depth: Float {
        (points.map(\.z).max() ?? 0) - (points.map(\.z).min() ?? 0)
    }

    var area: Float {
        guard points.count > 2 else { return 0 }
        let twiceArea = points.indices.reduce(Float.zero) { result, index in
            let current = points[index]
            let next = points[(index + 1) % points.count]
            return result + current.x * next.z - next.x * current.z
        }
        return abs(twiceArea) * 0.5
    }
}

/// Geometry copied from the reference SVG in the supplied HTML.
///
/// It intentionally contains only the example floor plan. SVG import and editing
/// controls are not part of the home scene.
enum FloorPlanGeometry {
    static let wallHeight: Float = 1.35
    static let wallThickness: Float = 0.075
    static let sceneWidth: Float = 10
    static let sceneDepth: Float = 520 / 60
    static let defaultSelectedRoomID = 5

    private static let sourceWalls: [FloorPlanSegment] = [
        segment(60, 40, 660, 40),
        segment(660, 40, 660, 560),
        segment(660, 560, 60, 560),
        segment(60, 560, 60, 40),
        segment(340, 40, 340, 560),
        segment(340, 275, 660, 275),
        segment(60, 240, 340, 240),
        segment(225, 240, 225, 560),
        segment(60, 420, 225, 420)
    ]

    private static let sourceDoorways: [FloorPlanSegment] = [
        segment(250, 240, 315, 240),
        segment(225, 300, 225, 360),
        segment(225, 460, 225, 520),
        segment(340, 180, 340, 240),
        segment(340, 330, 340, 400),
        segment(250, 560, 310, 560)
    ]

    static let rooms: [FloorPlanRoom] = [
        room(0, [(60, 40), (340, 40), (340, 240), (60, 240)]),
        room(1, [(60, 240), (225, 240), (225, 420), (60, 420)]),
        room(2, [(60, 420), (225, 420), (225, 560), (60, 560)]),
        room(3, [(225, 240), (340, 240), (340, 560), (225, 560)]),
        room(4, [(340, 40), (660, 40), (660, 275), (340, 275)]),
        room(5, [(340, 275), (660, 275), (660, 560), (340, 560)])
    ]

    static let wallSegments: [FloorPlanSegment] = sourceWalls
        .flatMap { subtractDoorways(from: $0, doorways: sourceDoorways) }
        .map(worldSegment)

    static let outerCorners: [FloorPlanPoint] = [
        worldPoint(60, 40),
        worldPoint(660, 40),
        worldPoint(660, 560),
        worldPoint(60, 560)
    ]

    static func boundarySegments(for room: FloorPlanRoom) -> [FloorPlanSegment] {
        let worldDoorways = sourceDoorways.map(worldSegment)
        return room.points.indices.flatMap { index in
            let edge = FloorPlanSegment(
                start: room.points[index],
                end: room.points[(index + 1) % room.points.count]
            )
            return subtractDoorways(from: edge, doorways: worldDoorways)
        }
    }

    private static func room(
        _ id: Int,
        _ points: [(Float, Float)]
    ) -> FloorPlanRoom {
        FloorPlanRoom(
            id: id,
            points: points.map { worldPoint($0.0, $0.1) }
        )
    }

    private static func segment(
        _ x1: Float,
        _ y1: Float,
        _ x2: Float,
        _ y2: Float
    ) -> FloorPlanSegment {
        FloorPlanSegment(
            start: FloorPlanPoint(x: x1, z: y1),
            end: FloorPlanPoint(x: x2, z: y2)
        )
    }

    private static func worldPoint(_ x: Float, _ y: Float) -> FloorPlanPoint {
        let scale: Float = 10 / 600
        return FloorPlanPoint(
            x: (x - 360) * scale,
            z: (y - 300) * scale
        )
    }

    private static func worldSegment(_ segment: FloorPlanSegment) -> FloorPlanSegment {
        FloorPlanSegment(
            start: worldPoint(segment.start.x, segment.start.z),
            end: worldPoint(segment.end.x, segment.end.z)
        )
    }

    private static func subtractDoorways(
        from wall: FloorPlanSegment,
        doorways: [FloorPlanSegment]
    ) -> [FloorPlanSegment] {
        let dx = wall.end.x - wall.start.x
        let dz = wall.end.z - wall.start.z
        let lengthSquared = dx * dx + dz * dz
        guard lengthSquared > 0.000001 else { return [] }

        func parameter(of point: FloorPlanPoint) -> Float {
            ((point.x - wall.start.x) * dx + (point.z - wall.start.z) * dz) / lengthSquared
        }

        func distanceFromWall(_ point: FloorPlanPoint) -> Float {
            abs((point.x - wall.start.x) * dz - (point.z - wall.start.z) * dx)
                / sqrt(lengthSquared)
        }

        var spans: [(Float, Float)] = [(0, 1)]

        for doorway in doorways {
            guard distanceFromWall(doorway.start) < 0.02,
                  distanceFromWall(doorway.end) < 0.02 else {
                continue
            }

            let first = parameter(of: doorway.start)
            let second = parameter(of: doorway.end)
            let lower = max(0, min(first, second))
            let upper = min(1, max(first, second))
            guard upper - lower > 0.001 else { continue }

            spans = spans.flatMap { current -> [(Float, Float)] in
                let left = (current.0, min(current.1, lower))
                let right = (max(current.0, upper), current.1)
                return [left, right].filter { $0.1 - $0.0 > 0.001 }
            }
        }

        func point(at parameter: Float) -> FloorPlanPoint {
            FloorPlanPoint(
                x: wall.start.x + dx * parameter,
                z: wall.start.z + dz * parameter
            )
        }

        return spans.map {
            FloorPlanSegment(start: point(at: $0.0), end: point(at: $0.1))
        }
    }
}
