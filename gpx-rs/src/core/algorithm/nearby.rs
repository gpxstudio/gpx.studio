//! The points that are close to some lines, for example the waypoints along the selected tracks.

use std::collections::HashMap;

use crate::LngLat;

const METERS_PER_DEGREE: f64 = 111_320.0;

/// A place where a line passes close to a point.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct NearbyPoint {
    /// Index of the point, among the points that were searched.
    pub point: usize,
    /// Index of the first vertex of the segment of the line that passes the closest to the point,
    /// the vertices of all the lines being numbered one line after the other.
    pub index: usize,
    /// Where the point projects on that segment: from 0 at its first vertex towards 1 at the next
    /// one. A place at a vertex is given by that vertex, with 0.
    pub t: f64,
    /// Distance from the point to the line, in meters.
    pub distance: f64,
}

/// The places where the lines pass within `max_distance` (m) of the points, in the order of the
/// lines. A line that comes close to a point several times (a loop that ends where it starts, an
/// out-and-back) gives a place for each pass: the closest one of the consecutive segments that
/// are close enough. Planar approximation, around each segment.
pub fn points_near_lines<L, I>(lines: L, points: &[LngLat], max_distance: f64) -> Vec<NearbyPoint>
where
    L: IntoIterator<Item = I>,
    I: IntoIterator<Item = LngLat>,
{
    let mut nearby = vec![];
    if points.is_empty() {
        return nearby;
    }
    let tree = KdTree::new(points);
    let mut start = 0;
    for line in lines {
        start = tree.places_along(line, start, max_distance, &mut nearby);
    }
    nearby.sort_by(|a, b| a.index.cmp(&b.index).then(a.t.total_cmp(&b.t)));
    nearby
}

/// The passes of the current line close to each point: the last segment that is close to it,
/// and the closest place so far.
#[derive(Default)]
struct Passes(HashMap<usize, (usize, NearbyPoint)>);

impl Passes {
    /// Continues or starts the passes close to the segment from `a` to `b`, which starts at the
    /// vertex `index`. A pass that does not continue at the next segment is over.
    fn visit(
        &mut self,
        tree: &KdTree,
        a: LngLat,
        b: LngLat,
        index: usize,
        max_distance: f64,
        nearby: &mut Vec<NearbyPoint>,
    ) {
        tree.within_segment(a, b, max_distance, |point, distance, t| {
            // the end of the segment is the start of the next one, the same place
            let (at, t) = if t == 1.0 {
                (index + 1, 0.0)
            } else {
                (index, t)
            };
            let place = NearbyPoint {
                point,
                index: at,
                t,
                distance,
            };
            match self.0.get_mut(&point) {
                Some((last, closest)) if *last + 1 == index => {
                    *last = index;
                    if distance < closest.distance {
                        *closest = place;
                    }
                }
                Some(pass) => nearby.push(std::mem::replace(pass, (index, place)).1),
                None => {
                    self.0.insert(point, (index, place));
                }
            }
        });
    }

    /// Ends all the passes, at the end of a line.
    fn close(&mut self, nearby: &mut Vec<NearbyPoint>) {
        nearby.extend(self.0.drain().map(|(_, (_, closest))| closest));
    }
}

/// A static 2D KD-tree of points, in degrees: an implicit tree in a sorted array, the node of
/// `lo..hi` being its middle point, split on the longitude and the latitude alternately. Built
/// once, it answers for as many lines as needed.
pub struct KdTree {
    points: Vec<(LngLat, usize)>,
}

impl KdTree {
    pub fn new(points: &[LngLat]) -> Self {
        let mut points: Vec<(LngLat, usize)> = points.iter().copied().zip(0..).collect();
        build(&mut points, 0);
        KdTree { points }
    }

    /// The places where a single line passes within `max_distance` (m) of the points, as in
    /// [`points_near_lines`], its vertices being numbered from 0.
    pub fn near_line(
        &self,
        line: impl IntoIterator<Item = LngLat>,
        max_distance: f64,
    ) -> Vec<NearbyPoint> {
        let mut nearby = vec![];
        self.places_along(line, 0, max_distance, &mut nearby);
        nearby.sort_by(|a, b| a.index.cmp(&b.index).then(a.t.total_cmp(&b.t)));
        nearby
    }

    /// Adds the places of a line whose first vertex is numbered `start`, and returns the number
    /// of its last vertex plus one.
    fn places_along(
        &self,
        line: impl IntoIterator<Item = LngLat>,
        start: usize,
        max_distance: f64,
        nearby: &mut Vec<NearbyPoint>,
    ) -> usize {
        let mut passes = Passes::default();
        let mut index = start;
        let mut previous = None;
        for vertex in line {
            if let Some(previous) = previous {
                passes.visit(self, previous, vertex, index - 1, max_distance, nearby);
            }
            previous = Some(vertex);
            index += 1;
        }
        if let (Some(vertex), true) = (previous, index == start + 1) {
            // a line of a single vertex
            passes.visit(self, vertex, vertex, start, max_distance, nearby);
        }
        passes.close(nearby);
        index
    }

    /// Calls `found(point, distance, t)` for each point within `max_distance` (m) of the segment
    /// from `a` to `b`, `t` being where it projects on the segment, from 0 at `a` to 1 at `b`.
    fn within_segment(
        &self,
        a: LngLat,
        b: LngLat,
        max_distance: f64,
        mut found: impl FnMut(usize, f64, f64),
    ) {
        // the box of the segment, widened by the distance: the meters of a degree of longitude
        // are the fewest at the latitude the farthest from the equator
        let dlat = max_distance / METERS_PER_DEGREE;
        let lat_min = a.lat.min(b.lat) - dlat;
        let lat_max = a.lat.max(b.lat) + dlat;
        let widest = lat_min.abs().max(lat_max.abs()).min(89.0);
        let dlng = dlat / widest.to_radians().cos();
        let min = [a.lng.min(b.lng) - dlng, lat_min];
        let max = [a.lng.max(b.lng) + dlng, lat_max];

        let kx = ((a.lat + b.lat) / 2.0).to_radians().cos() * METERS_PER_DEGREE;
        let ky = METERS_PER_DEGREE;
        let (dx, dy) = ((b.lng - a.lng) * kx, (b.lat - a.lat) * ky);
        let length = dx * dx + dy * dy;
        self.search(0, self.points.len(), 0, &min, &max, &mut |p, point| {
            let (px, py) = ((p.lng - a.lng) * kx, (p.lat - a.lat) * ky);
            let t = if length == 0.0 {
                0.0
            } else {
                ((px * dx + py * dy) / length).clamp(0.0, 1.0)
            };
            let distance = (px - t * dx).hypot(py - t * dy);
            if distance <= max_distance {
                found(point, distance, t);
            }
        });
    }

    /// Calls `visit` with the points of `lo..hi` that may be in the box from `min` to `max`.
    fn search(
        &self,
        lo: usize,
        hi: usize,
        axis: usize,
        min: &[f64; 2],
        max: &[f64; 2],
        visit: &mut impl FnMut(LngLat, usize),
    ) {
        if lo >= hi {
            return;
        }
        let mid = (lo + hi) / 2;
        let (point, index) = self.points[mid];
        let split = coordinate(point, axis);
        visit(point, index);
        if min[axis] <= split {
            self.search(lo, mid, 1 - axis, min, max, visit);
        }
        if max[axis] >= split {
            self.search(mid + 1, hi, 1 - axis, min, max, visit);
        }
    }
}

fn build(points: &mut [(LngLat, usize)], axis: usize) {
    if points.len() <= 1 {
        return;
    }
    let mid = points.len() / 2;
    points.select_nth_unstable_by(mid, |p, q| {
        coordinate(p.0, axis).total_cmp(&coordinate(q.0, axis))
    });
    let (left, right) = points.split_at_mut(mid);
    build(left, 1 - axis);
    build(&mut right[1..], 1 - axis);
}

fn coordinate(point: LngLat, axis: usize) -> f64 {
    if axis == 0 { point.lng } else { point.lat }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(lng: f64, lat: f64) -> LngLat {
        LngLat { lng, lat }
    }

    /// `meters` north of the given point.
    fn north(point: LngLat, meters: f64) -> LngLat {
        at(point.lng, point.lat + meters / METERS_PER_DEGREE)
    }

    #[test]
    fn test_point_beside_the_middle_of_a_long_segment() {
        // a 1.1 km segment along the equator, a point 30 m from its middle: far from both ends
        let line = [at(0.0, 0.0), at(0.01, 0.0)];
        let found = points_near_lines([line], &[north(at(0.005, 0.0), 30.0)], 50.0);
        assert_eq!(found.len(), 1);
        assert_eq!((found[0].point, found[0].index), (0, 0));
        assert!((found[0].t - 0.5).abs() < 1e-9);
        assert!((found[0].distance - 30.0).abs() < 1e-6);
    }

    #[test]
    fn test_points_too_far_are_left_out() {
        let line = [at(0.0, 0.0), at(0.01, 0.0)];
        let points = [north(at(0.005, 0.0), 80.0), at(0.0105, 0.0)];
        assert!(points_near_lines([line], &points, 50.0).is_empty());
    }

    #[test]
    fn test_every_point_close_enough_is_found() {
        // two points next to each other: not only the closest one
        let line = [at(0.0, 0.0), at(0.01, 0.0)];
        let points = [north(at(0.005, 0.0), 10.0), north(at(0.005, 0.0), 20.0)];
        let mut found: Vec<usize> = points_near_lines([line], &points, 50.0)
            .iter()
            .map(|place| place.point)
            .collect();
        found.sort();
        assert_eq!(found, [0, 1]);
    }

    #[test]
    fn test_consecutive_segments_make_one_pass() {
        // a point close to a vertex is close to both segments around it, and to the ones before
        let line: Vec<LngLat> = (0..10).map(|i| at(i as f64 * 0.0001, 0.0)).collect();
        let found = points_near_lines([line], &[north(at(0.0005, 0.0), 5.0)], 50.0);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].index, 5);
        assert!(found[0].t.abs() < 1e-9);
    }

    #[test]
    fn test_out_and_back_makes_two_passes() {
        let line = [
            at(0.0, 0.0),
            at(0.01, 0.0),
            at(0.02, 0.0),
            at(0.01, 0.0),
            at(0.0, 0.0),
        ];
        let found = points_near_lines([line], &[north(at(0.005, 0.0), 10.0)], 50.0);
        let places: Vec<(usize, f64)> = found.iter().map(|place| (place.index, place.t)).collect();
        assert_eq!(found.len(), 2);
        assert_eq!(places[0].0, 0);
        assert_eq!(places[1].0, 3);
        assert!((places[0].1 - 0.5).abs() < 1e-9 && (places[1].1 - 0.5).abs() < 1e-9);
    }

    #[test]
    fn test_lines_are_numbered_one_after_the_other_and_not_joined() {
        // the end of the first line and the start of the second one, at the same place
        let first = vec![at(0.0, 0.0), at(0.01, 0.0)];
        let second = vec![at(0.01, 0.0), at(0.02, 0.0)];
        let found = points_near_lines([first, second], &[north(at(0.01, 0.0), 10.0)], 50.0);
        let places: Vec<(usize, f64)> = found.iter().map(|place| (place.index, place.t)).collect();
        assert_eq!(places, [(1, 0.0), (2, 0.0)]);
    }

    #[test]
    fn test_line_of_a_single_vertex() {
        let lines = [vec![], vec![at(1.0, 1.0)]];
        let found = points_near_lines(lines, &[north(at(1.0, 1.0), 20.0)], 50.0);
        assert_eq!(found.len(), 1);
        assert_eq!((found[0].index, found[0].t), (0, 0.0));
        assert!((found[0].distance - 20.0).abs() < 1e-6);
    }

    #[test]
    fn test_far_from_the_equator() {
        // at 60°, a degree of longitude is half as long: the box must be widened as much
        let line = [at(10.0, 60.0), at(10.0, 60.01)];
        let east = 40.0 / (METERS_PER_DEGREE * 60f64.to_radians().cos());
        let found = points_near_lines([line], &[at(10.0 + east, 60.005)], 50.0);
        assert_eq!(found.len(), 1);
        assert!((found[0].distance - 40.0).abs() < 0.1);
    }

    #[test]
    fn test_same_as_comparing_every_point_with_every_segment() {
        // pseudo-random points and a wandering line, in an area of a few km
        let mut state = 12345u64;
        let mut random = move || {
            state = state
                .wrapping_mul(6364136223846793005)
                .wrapping_add(1442695040888963407);
            (state >> 11) as f64 / (1u64 << 53) as f64
        };
        let points: Vec<LngLat> = (0..300)
            .map(|_| at(5.0 + random() * 0.05, 45.0 + random() * 0.05))
            .collect();
        let mut position = at(5.0, 45.0);
        let line: Vec<LngLat> = (0..2000)
            .map(|_| {
                position = at(
                    (position.lng + (random() - 0.45) * 0.001).clamp(5.0, 5.05),
                    (position.lat + (random() - 0.45) * 0.001).clamp(45.0, 45.05),
                );
                position
            })
            .collect();
        let max_distance = 40.0;

        let found = points_near_lines([line.clone()], &points, max_distance);

        // for each point, the segments close to it, without the tree
        for (p, point) in points.iter().enumerate() {
            let close: Vec<usize> = line
                .windows(2)
                .enumerate()
                .filter(|(_, segment)| {
                    let single = KdTree::new(&[*point]);
                    let mut close = false;
                    single.within_segment(segment[0], segment[1], max_distance, |_, _, _| {
                        close = true
                    });
                    close
                })
                .map(|(i, _)| i)
                .collect();
            // one place per run of consecutive segments
            let runs = close.windows(2).filter(|w| w[1] != w[0] + 1).count()
                + usize::from(!close.is_empty());
            let places: Vec<&NearbyPoint> = found.iter().filter(|f| f.point == p).collect();
            assert_eq!(places.len(), runs, "point {p}");
            for place in places {
                let segment = if place.t == 0.0 && place.index > 0 && !close.contains(&place.index)
                {
                    place.index - 1
                } else {
                    place.index
                };
                assert!(close.contains(&segment));
                assert!(place.distance <= max_distance);
            }
        }
    }
}
