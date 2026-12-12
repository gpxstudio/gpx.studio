use std::collections::{HashMap, HashSet};

use crate::{
    FileId, FileWaypointsRevisionId, Files, KdTree, Selection, TrackSegmentId,
    TrackSegmentRevisionId, WaypointId,
};

/// How close (m) to a segment a waypoint of its file is to be placed along it.
pub const NEARBY_WAYPOINT_DISTANCE: f64 = 100.0;

/// A place where the selection passes close to a waypoint of the file of that part of it.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct NearbyWaypoint {
    pub file_id: FileId,
    pub waypoint_id: WaypointId,
    /// Index in the selection of the first trackpoint of the segment that passes the closest.
    pub index: usize,
    /// Where the waypoint projects on that segment, from 0 at the trackpoint towards 1 at the
    /// next one.
    pub t: f64,
}

/// A place along a segment, its trackpoints numbered from 0.
#[derive(Debug, Clone, Copy, PartialEq)]
struct Place {
    waypoint_id: WaypointId,
    index: usize,
    t: f64,
}

#[derive(Debug)]
struct Entry {
    rev_id: TrackSegmentRevisionId,
    wpt_rev_id: FileWaypointsRevisionId,
    places: Vec<Place>,
}

/// The places of the waypoints of each file along each of its segments, within `max_distance`
/// (m), see [`KdTree::near_line`]. Each file is on its own: a segment only meets the waypoints
/// of its file, so its places depend on nothing else, and they are only found again when the
/// segment or the waypoints of its file change. The places of a selection are those of its
/// segments, one after the other.
#[derive(Debug)]
pub struct NearbyWaypointsCache {
    max_distance: f64,
    segments: HashMap<(FileId, TrackSegmentId), Entry>,
}

impl Default for NearbyWaypointsCache {
    fn default() -> Self {
        Self::new(NEARBY_WAYPOINT_DISTANCE)
    }
}

impl NearbyWaypointsCache {
    pub fn new(max_distance: f64) -> Self {
        NearbyWaypointsCache {
            max_distance,
            segments: HashMap::new(),
        }
    }

    pub fn update(&mut self, files: Option<&Files>) {
        let mut existing = HashSet::new();
        for file in files.into_iter().flat_map(|files| files.values()) {
            // built for the first segment of the file to update, if any
            let mut tree = None;
            for seg in file.segments() {
                let key = (file.id, seg.id);
                existing.insert(key);
                if self
                    .segments
                    .get(&key)
                    .is_some_and(|e| e.rev_id == seg.rev_id && e.wpt_rev_id == file.wpt.rev_id)
                {
                    continue;
                }
                let places = if file.wpt.is_empty() {
                    vec![]
                } else {
                    let tree = tree.get_or_insert_with(|| {
                        let coordinates: Vec<_> =
                            file.wpt.iter().map(|wpt| wpt.coordinates).collect();
                        KdTree::new(&coordinates)
                    });
                    let waypoints: Vec<_> = file.wpt.iter().map(|wpt| wpt.id).collect();
                    tree.near_line(seg.iter().map(|trkpt| trkpt.coordinates), self.max_distance)
                        .into_iter()
                        .map(|place| Place {
                            waypoint_id: waypoints[place.point],
                            index: place.index,
                            t: place.t,
                        })
                        .collect()
                };
                self.segments.insert(
                    key,
                    Entry {
                        rev_id: seg.rev_id,
                        wpt_rev_id: file.wpt.rev_id,
                        places,
                    },
                );
            }
        }
        self.segments.retain(|key, _| existing.contains(key));
    }

    /// The places where the segments of the statistics of the selection pass close to a
    /// waypoint of their own file, in their order, trackpoints being numbered as in the
    /// statistics.
    ///
    /// A selection of waypoints, some or all of them, has the statistics of their file: the
    /// places are the ones of all its waypoints along its segments.
    pub fn selected(
        &self,
        files: &Files,
        selection: &Selection,
        order: &[FileId],
    ) -> Vec<NearbyWaypoint> {
        let locations = match selection {
            Selection::Waypoints { .. } | Selection::Waypoint { .. } => {
                selection.to_files().segment_locations(files, order)
            }
            _ => selection.segment_locations(files, order),
        };
        let mut nearby = vec![];
        let mut offset = 0;
        for location in locations {
            let seg = location.segment(files);
            if let Some(entry) = self.segments.get(&(location.file_id, seg.id)) {
                nearby.extend(entry.places.iter().map(|place| NearbyWaypoint {
                    file_id: location.file_id,
                    waypoint_id: place.waypoint_id,
                    index: offset + place.index,
                    t: place.t,
                }));
            }
            offset += seg.len();
        }
        nearby
    }
}

#[cfg(test)]
mod tests {
    use std::rc::Rc;

    use crate::{Apply, Load, Waypoint, WaypointChunk, engine::command::fixture::Fixture};

    use super::*;

    /// A file of several tracks and segments, with a waypoint on the third trackpoint of the
    /// second segment of its first track.
    fn loaded() -> (Fixture, FileId, WaypointId) {
        let mut fx = Fixture::default();
        let data = std::fs::read("data/with_tracks_and_segments.gpx").unwrap();
        Load {
            data: &data,
            name: "file",
        }
        .apply(&mut fx.state())
        .unwrap();
        let id = fx.order.0[0];
        let mut file = (*fx.files[&id]).clone();
        let waypoint = Waypoint {
            coordinates: file.trk[0].trkseg[1].iter().nth(2).unwrap().coordinates,
            ..Default::default()
        };
        let wpt_id = waypoint.id;
        file.wpt = crate::Waypoints::new([WaypointChunk {
            wpt: vec![waypoint],
            ..Default::default()
        }]);
        fx.files.insert(id, Rc::new(file));
        (fx, id, wpt_id)
    }

    fn places(cache: &NearbyWaypointsCache, file: FileId, seg: TrackSegmentId) -> *const Place {
        cache.segments[&(file, seg)].places.as_ptr()
    }

    #[test]
    fn test_places_are_numbered_in_the_selection() {
        let (fx, id, wpt_id) = loaded();
        let mut cache = NearbyWaypointsCache::new(1.0);
        cache.update(Some(&fx.files));
        let file = &fx.files[&id];
        let seg = &file.trk[0].trkseg[1];
        let place = |index| NearbyWaypoint {
            file_id: id,
            waypoint_id: wpt_id,
            index,
            t: 0.0,
        };

        let segment = Selection::TrackSegment {
            file_id: id,
            trk_id: file.trk[0].id,
            trkseg_ids: [seg.id].into(),
        };
        assert_eq!(cache.selected(&fx.files, &segment, &fx.order.0), [place(2)]);

        // the whole file: after the trackpoints of the segments before it
        let whole = Selection::File {
            file_ids: [id].into(),
        };
        let locations = whole.segment_locations(&fx.files, &fx.order.0);
        let before: usize = locations
            .iter()
            .map(|location| location.segment(&fx.files))
            .take_while(|s| s.id != seg.id)
            .map(|s| s.len())
            .sum();
        assert!(before > 0);
        assert_eq!(
            cache.selected(&fx.files, &whole, &fx.order.0),
            [place(before + 2)]
        );
        // a selection of waypoints has the statistics of their file
        let waypoints = Selection::Waypoints { file_id: id };
        assert_eq!(
            cache.selected(&fx.files, &waypoints, &fx.order.0),
            [place(before + 2)]
        );
        assert!(
            cache
                .selected(&fx.files, &Selection::Empty, &fx.order.0)
                .is_empty()
        );
    }

    #[test]
    fn test_only_changed_segments_or_waypoints_are_searched_again() {
        let (mut fx, id, _) = loaded();
        let mut cache = NearbyWaypointsCache::new(1.0);
        cache.update(Some(&fx.files));
        let (seg0, seg1) = {
            let trk = &fx.files[&id].trk[0];
            (trk.trkseg[0].id, trk.trkseg[1].id)
        };
        let before = places(&cache, id, seg1);

        // another segment changes: the places along this one are kept
        let mut file = (*fx.files[&id]).clone();
        let seg = &mut file.trk[0].trkseg[0];
        seg.splice(0, 0, vec![Default::default()]);
        seg.rev_id = Default::default();
        let rev = seg.rev_id;
        fx.files.insert(id, Rc::new(file));
        cache.update(Some(&fx.files));
        assert_eq!(cache.segments[&(id, seg0)].rev_id, rev);
        assert_eq!(places(&cache, id, seg1), before);

        // the waypoints change: the places along every segment of the file are searched again
        let mut file = (*fx.files[&id]).clone();
        file.wpt = crate::Waypoints::new([WaypointChunk {
            wpt: vec![Waypoint {
                coordinates: file.trk[0].trkseg[1].iter().nth(2).unwrap().coordinates,
                ..Default::default()
            }],
            ..Default::default()
        }]);
        fx.files.insert(id, Rc::new(file));
        cache.update(Some(&fx.files));
        assert_ne!(places(&cache, id, seg1), before);

        cache.update(None);
        assert!(cache.segments.is_empty());
    }
}
