// The warehouse crew: sculpted, animated workers from Microsoft's Rocketbox library
// (MIT licence, see assets/people). They load after the scene, so the page never waits.
import * as THREE from './vendor/three-r136.min.js';
import { mod, smooth } from './kit.js';
import { liquidBottle } from './shapes.js';

const WALK_SPEED = 1.3;                       // metres a second at the recorded pace
export function createCrew(scene, envMap, { lite }) {
    const wanted = [], crew = [], models = {};
    let ready = false;
    const loader = new THREE.GLTFLoader();
    const load = name => loader.loadAsync(new URL(`../assets/people/worker-${name}.glb`, import.meta.url).href).then(g => {
        g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material.envMapIntensity = 0.5; } });
        models[name] = g;
    });
    Promise.all(['a', 'b', 'c'].map(load)).then(() => { ready = true; wanted.splice(0).forEach(make); }).catch(e => console.warn('Workers could not load:', e.message));

    function make(job) {
        const model = models[job.who], body = THREE.cloneSkinned(model.scene), mixer = new THREE.AnimationMixer(body);
        const clip = name => mixer.clipAction(THREE.AnimationClip.findByName(model.animations, name));
        const p = { ...job, body, mixer, holder: job.parent || scene, last: null };
        if (job.route) { p.walk = clip('walk').play(); p.idle = clip('idle').play(); } else p.action = clip(job.clip).play();
        p.holder.add(body);
        if (job.at) { body.position.set(...job.at); body.rotation.y = job.turn || 0; }
        if (job.clip === 'drink') giveBottle(p);
        if (job.tool) {                                                    // something held in the right hand
            p.mixer.setTime(0.5); body.updateWorldMatrix(true, true);
            const hand = body.getObjectByName('Bip01_R_Hand'), a = hand.getWorldPosition(new THREE.Vector3()), b = body.getObjectByName('Bip01_R_Finger2').getWorldPosition(new THREE.Vector3());
            job.tool.position.copy(a).lerp(b, 0.9); job.tool.rotation.y = job.turn || 0; scene.add(job.tool); job.tool.updateWorldMatrix(true, false); hand.attach(job.tool);
        }
        crew.push(p);
    }
    function giveBottle(p) {
        const find = n => p.body.getObjectByName(n), hand = find('Bip01_R_Hand'), finger = find('Bip01_R_Finger2');
        p.mixer.setTime(0.5); p.body.updateWorldMatrix(true, true);
        const a = hand.getWorldPosition(new THREE.Vector3()), b = finger.getWorldPosition(new THREE.Vector3());
        p.bottle = liquidBottle(envMap, 0.3); p.bottle.cap.visible = false;
        const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(p.body.getWorldQuaternion(new THREE.Quaternion()));
        p.bottle.group.position.copy(a).lerp(b, 1.05).addScaledVector(forward, 0.025).add(new THREE.Vector3(0, -0.14, 0));
        scene.add(p.bottle.group); p.bottle.group.updateWorldMatrix(true, false);
        p.hand = hand; p.finger = finger; p.head = find('Bip01_Head');
        hand.attach(p.bottle.group);                                       // from now on it goes where the hand goes
    }
    const at = new THREE.Vector3(), palm = new THREE.Vector3(), lips = new THREE.Vector3(), axis = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    const turn = new THREE.Quaternion(), held = new THREE.Quaternion(), place = new THREE.Vector3(), size = new THREE.Vector3(), side = new THREE.Vector3(), pose = new THREE.Matrix4();
    // The recording was made without a bottle. As the hand reaches the face, guide the
    // neck of the bottle to the lips, raise its base and tip the head back a little.
    function sip(p) {
        const b = p.bottle.group;
        if (!p.rest) p.rest = { position: b.position.clone(), quaternion: b.quaternion.clone(), scale: b.scale.clone() };
        b.position.copy(p.rest.position); b.quaternion.copy(p.rest.quaternion); b.scale.copy(p.rest.scale);
        p.body.updateWorldMatrix(true, true);
        p.hand.getWorldPosition(palm); p.finger.getWorldPosition(at); palm.lerp(at, 0.7);
        p.head.getWorldPosition(at);
        const w = 1 - smooth(0.2, 0.36, palm.distanceTo(at));
        if (w <= 0) return;
        const face = p.body.getWorldQuaternion(turn), tip = w * (0.2 + (1 - p.bottle.level) * 0.2);
        side.set(1, 0, 0).applyQuaternion(face);
        p.head.parent.getWorldQuaternion(held).invert();
        p.head.quaternion.premultiply(turn.setFromAxisAngle(side.clone().applyQuaternion(held), -tip));
        p.body.getWorldQuaternion(turn);
        lips.set(0, -0.012 + tip * 0.07, 0.118).applyQuaternion(turn).add(at);
        palm.y = Math.max(palm.y, lips.y + 0.02 + (1 - p.bottle.level) * 0.1);
        axis.copy(lips).sub(palm).normalize();
        b.matrixWorld.decompose(place, held, size);
        turn.setFromUnitVectors(UP.clone().applyQuaternion(held), axis).multiply(held);
        held.slerp(turn, w);
        const mouthAt = lips.addScaledVector(axis, -size.y * 0.985);               // where the base goes if the rim is at the lips
        place.lerp(mouthAt, w);
        pose.compose(place, held, size).premultiply(p.hand.matrixWorld.clone().invert()).decompose(b.position, b.quaternion, b.scale);
    }
    return {
        add(job) { if (lite && job.extra) return; ready ? make(job) : wanted.push(job); },
        update(t, cameraZ) {
            for (const p of crew) {
                let z = p.route ? p.route[1] : p.body.getWorldPosition(at).z;
                const near = z < cameraZ + 6 && z > cameraZ - (lite ? 34 : 52);
                p.body.visible = near; if (!near) { p.last = t; continue; }
                const dt = p.last === null ? 0 : Math.min(t - p.last, 0.1); p.last = t;
                if (p.route) {
                    const [x0, z0, x1, z1] = p.route, far = Math.hypot(x1 - x0, z1 - z0), pace = WALK_SPEED * (p.pace || 0.85), pause = 5, beat = far / pace + pause;
                    const c = mod(t + (p.phase || 0), beat * 2), back = c >= beat, local = c % beat, f = Math.min(local * pace / far, 1), k = back ? 1 - f : f;
                    p.body.position.set(x0 + (x1 - x0) * k, 0, z0 + (z1 - z0) * k);
                    const way = Math.atan2(x1 - x0, z1 - z0) + (back ? Math.PI : 0), rest = f >= 1 ? Math.min((local - far / pace) / pause, 1) : 0;
                    p.body.rotation.y = way + Math.PI * rest * rest * (3 - 2 * rest);     // turns round while pausing
                    const w = f < 1 ? Math.min(1, local * 2.5, (1 - f) * far / pace * 2.5) : 0;
                    p.walk.setEffectiveWeight(Math.max(0.001, w)); p.idle.setEffectiveWeight(Math.max(0.001, 1 - w));
                    p.walk.setEffectiveTimeScale(p.pace || 0.85);
                } else if (p.clip === 'sit') { p.mixer.setTime(5 + Math.sin(t * 0.5) * 1.2); continue; }
                p.mixer.update(dt);
                if (p.bottle) {
                    const s = p.action.time;                              // two drinks in each 35-second loop
                    p.bottle.level = s < 4 ? 0.8 : s < 10 ? 0.8 - (s - 4) * 0.045 : s < 17.5 ? 0.53 : s < 25 ? 0.53 - (s - 17.5) * 0.045 : s < 33 ? 0.19 : 0.19 + (s - 33) * 0.35;
                    sip(p); p.bottle.update(dt);
                }
            }
        },
        crew,
    };
}
