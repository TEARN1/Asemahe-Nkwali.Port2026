// Where everything stands. Metres; x is across, z is along the aisles, y is up.
// The warehouse is x -21..21, z -26..26. The yard and the road are beyond z 26.
export const HALL = { x: 21, z: 26, high: 7.5 };
export const DOORS = [-12, 0, 12], DOOR_WIDE = 5.4, DOOR_HIGH = 4.8;
export const PALLET = { w: 1.2, d: 1.0, h: 0.17 };

export const LEVELS = [0, 1.62, 3.3];                       // height of each shelf
export const BAY = 2.8, BAYS = 6, RACK_Z = -22, RACK_DEPTH = 1.0, RACK_HIGH = 4.7;
// Each aisle has a rack on both sides. `face` is the way its pallets look.
export const AISLES = [{ name: 'A', x: -17 }, { name: 'B', x: -10 }, { name: 'C', x: -3 }];
export const RACKS = AISLES.flatMap(a => [{ aisle: a.name, x: a.x - 2.85, face: 1, odd: 1 }, { aisle: a.name, x: a.x + 2.85, face: -1, odd: 0 }]);

export const slotAt = (rack, bay, side, level) => ({ x: RACKS[rack].x, y: LEVELS[level], z: RACK_Z + bay * BAY + BAY / 2 + (side ? 0.66 : -0.66), turn: RACKS[rack].face * Math.PI / 2 });
export const slotName = (rack, bay) => `${RACKS[rack].aisle}-${String(bay * 2 + (RACKS[rack].odd ? 1 : 2)).padStart(2, '0')}`;

export const ZONES = {
    bay1: { name: 'Bay 1', x: -12, z: 15, w: 3.4, d: 3.4 },
    bay2: { name: 'Bay 2', x: -5, z: 15, w: 3.4, d: 3.4 },
    bay3: { name: 'Bay 3', x: 2, z: 15, w: 3.4, d: 3.4 },
    bay4: { name: 'Bay 4', x: 17, z: 15, w: 3.4, d: 3.4 },
    receiving: { name: 'Receiving', x: 14, z: -20, w: 9, d: 5 },
    clinic: { name: 'Clinic site', x: -8, z: 148, w: 14, d: 7 },
};
// Upstairs: a steel platform with the planning desks, reached by stairs. The rail has a
// gap where pallets are lifted up. Step through it and you fall.
export const DECK = { x0: 16.6, x1: 20.8, z0: -13, z1: 2, y: 3, stairs: { x: 19.6, wide: 1.6, z0: 2, z1: 7.4 }, gap: [-2.6, -0.6] };
export const PICK = { x: 11, z0: -4.6, step: 0.82, count: 12 };             // the picking shelf, inside the robot track
// Places to press E
export const POINTS = {
    board: { name: 'Job board', x: 7.4, y: 0, z: 22.6, r: 1.9 },
    ppe: { name: 'Safety gear', x: 9.9, y: 0, z: 18.6, r: 1.8 },
    admin: { name: 'Picking admin desk', x: 9.2, y: 0, z: 14, r: 1.9 },
    stock: { name: 'Stock control desk', x: -19.2, y: 0, z: 4, r: 1.9 },
    lines: { name: 'Production planning desk', x: 19.4, y: 3, z: -10.6, r: 1.9 },
    supply: { name: 'Supply planning desk', x: 19.4, y: 3, z: -6, r: 1.9 },
    gas: { name: 'Gas cage', x: -18.4, y: 0, z: 14, r: 4.2 },
    charger: { name: 'Battery charger', x: 13.5, y: 0, z: 11.8, r: 3.2 },
    diesel: { name: 'Diesel pump', x: -24, y: 0, z: 42, r: 8 },
};
export const HELPER_HOME = { x: -13.5, z: 5, turn: 0 };
export const PARKING = { forklift: { x: 4, z: 3, turn: 0 }, ppt: { x: 8.5, z: 3, turn: 0 }, truck: { x: 0, z: 35, turn: -Math.PI / 2 } };
export const ROBOT_LOOP = [[7, -8], [14.4, -8], [14.4, 8], [7, 8]];

export const COLUMNS = [[2.2, -4], [-1.5, 10.5], [-20.4, 9], [20.4, -4], [20.4, 9], [11.5, 21], [-6, 21.5]];
// Things to steer around. Cones and drums move when hit.
export const CONES = [[5, 9.6], [5.9, 9.4], [5.2, 10.4], [-15.5, 19.5], [-16.3, 19.9]];
export const DRUMS = [[20, -15.6], [20, -16.4], [19.2, -16]];

// The truck's road: out of the yard, round the block and back. Each corner is rounded.
export const ROAD = [[14, 35], [46, 35], [46, 90], [46, 148], [0, 148], [-46, 148], [-46, 90], [-46, 35], [-14, 35]];
export const ROAD_WIDE = 9;
export const HUMPS = [[46, 62, 0], [20, 148, 1], [-46, 116, 0]];                          // x, z, runs along x?
export const ROADWORKS = [[43.2, 98], [44.1, 101], [45, 104], [45, 107], [45, 110], [44.1, 113], [43.2, 116]];
export const PARKED_CARS = [[-41.9, 70, 0], [-41.9, 78, 0], [26, 144, 1]];
export const CROSSING = { x: -46, z: 98 };
