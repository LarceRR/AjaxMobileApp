import Foundation
import Testing
@testable import Hello

struct FloorPlanGeometryTests {
    @Test
    func referencePlanContainsSixRooms() {
        #expect(FloorPlanGeometry.rooms.count == 6)
    }

    @Test
    func roomAreasCoverTheReferenceFootprint() {
        let area = FloorPlanGeometry.rooms.reduce(Float.zero) { $0 + $1.area }
        #expect(abs(area - 86.6667) < 0.01)
    }

    @Test
    func doorwaysAreRemovedFromWallSegments() {
        let doorway = FloorPlanPoint(x: (280 - 360) * 10 / 600, z: (240 - 300) * 10 / 600)

        let crossesDoorway = FloorPlanGeometry.wallSegments.contains { segment in
            let dx = segment.end.x - segment.start.x
            let dz = segment.end.z - segment.start.z
            let lengthSquared = dx * dx + dz * dz
            guard lengthSquared > 0 else { return false }

            let t = ((doorway.x - segment.start.x) * dx + (doorway.z - segment.start.z) * dz)
                / lengthSquared
            guard t >= 0, t <= 1 else { return false }

            let projectedX = segment.start.x + dx * t
            let projectedZ = segment.start.z + dz * t
            return hypot(doorway.x - projectedX, doorway.z - projectedZ) < 0.001
        }

        #expect(crossesDoorway == false)
    }

    @Test
    func allWallSegmentsHavePositiveLength() {
        #expect(FloorPlanGeometry.wallSegments.allSatisfy { $0.length > 0.001 })
    }
}
