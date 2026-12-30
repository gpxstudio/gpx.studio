/** Keep neighboring points in the nearest world copy for display in MapLibre. */
export function unwrap(coordinates: GeoJSON.Position[]): GeoJSON.Position[] {
    let result: GeoJSON.Position[] | undefined;
    let offset = 0;
    for (let i = 1; i < coordinates.length; i++) {
        const delta = coordinates[i][0] - coordinates[i - 1][0];
        if (delta > 180) offset -= 360;
        else if (delta < -180) offset += 360;
        if (offset !== 0) {
            result ??= coordinates.slice();
            const [lng, ...rest] = coordinates[i];
            result[i] = [lng + offset, ...rest];
        }
    }
    return result ?? coordinates;
}
