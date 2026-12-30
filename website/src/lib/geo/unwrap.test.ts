import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { unwrap } from './unwrap';

describe('unwrap', () => {
    it('preserves the original positions and elevations across repeated crossings', () => {
        const positions = [
            [179, 10, 50],
            [-179, 11, 60],
            [-178, 12, 70],
            [179, 13, 80],
        ];
        const original = structuredClone(positions);
        assert.deepEqual(unwrap(positions), [
            [179, 10, 50],
            [181, 11, 60],
            [182, 12, 70],
            [179, 13, 80],
        ]);
        assert.deepEqual(positions, original);
    });

    it('crosses westward and handles the same meridian in both notations', () => {
        assert.deepEqual(
            unwrap([
                [-180, 1],
                [180, 2],
                [179, 3],
            ]),
            [
                [-180, 1],
                [-180, 2],
                [-181, 3],
            ]
        );
    });

    it('reuses unchanged segments including exact half turns', () => {
        for (const segment of [
            [],
            [[1, 1]],
            [
                [0, 0],
                [180, 0],
            ],
            [
                [10, 2],
                [12, 3],
            ],
        ]) {
            assert.equal(unwrap(segment), segment);
        }
    });
});
