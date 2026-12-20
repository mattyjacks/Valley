const B = globalThis.BABYLON;
const saturate = value => Math.max(0, Math.min(1, Number(value) || 0));
const smooth = t => t * t * (3 - 2 * t);
const gestureAliases = {
  "wave-hello": "wave",
  "point-at-viewer": "point-viewer",
  "point-at-own-mouth": "point-mouth",
  "point-at-mouth": "point-mouth",
  "presenting-palm": "presenting",
  "hands-clasped": "hands-clasped",
};
export const expressions = {
  neutral: {},
  "warm-smile": { smile: .85, cheek_raise: .22 },
  "big-laugh": { laugh: .89, brows_raised: .14 },
  surprised: { eyes_wide: .72, brows_raised: .77, jaw_open: .45 },
  thinking: { brows_worried: .46, smirk_left: .30 },
  determined: { brows_angry: .61, lips_pursed: .15 },
  sad: { brows_worried: .59, sad_mouth: .75 },
  sleepy: { blink_left: .61, blink_right: .61, sad_mouth: .19 },
  curious: { brows_raised: .43, smirk_right: .26 },
  wink: { wink_left: .98 },
};
const normalize = name => String(name).toLowerCase().trim().replace(/[ _]+/g, "-");

export class ValleyPuppet {
  static async create(scene, path = "valley-3d.glb") {
    const url = new URL(path, document.baseURI);
    const folder = url.href.slice(0, url.href.lastIndexOf("/") + 1);
    const extension = url.pathname.toLowerCase().endsWith(".gltf") ? ".gltf" : ".glb";
    const result = await B.SceneLoader.ImportMeshAsync("", folder, url.href.slice(folder.length), scene, undefined, extension);
    return new ValleyPuppet(scene, result);
  }

  constructor(scene, result) {
    this.scene = scene;
    this.meshes = result.meshes.filter(mesh => mesh.getTotalVertices());
    this.nodes = [...result.meshes, ...result.transformNodes];
    this.groups = new Map(result.animationGroups.map(clip => [clip.name, clip]));
    this.skeletons = result.skeletons;
    this.bones = new Map(this.skeletons.flatMap(s => s.bones).map(bone => [bone.name, bone]));
    this.materials = new Set(this.meshes.map(mesh => mesh.material).filter(Boolean));
    this.textures = new Set([...this.materials].flatMap(material => material.getActiveTextures()));
    for (const texture of this.textures) texture.anisotropicFilteringLevel = 8;
    this.morphs = new Map();
    this.targets = new Set();
    for (const mesh of this.meshes) {
      const manager = mesh.morphTargetManager;
      if (!manager) continue;
      for (let i = 0; i < manager.numTargets; i++) {
        const target = manager.getTarget(i);
        if (this.targets.has(target)) continue;
        this.targets.add(target);
        const list = this.morphs.get(target.name) ?? [];
        list.push({ target, base: target.influence });
        this.morphs.set(target.name, list);
      }
    }
    this.manual = new Map();
    this.expression = {};
    this.outfit = "casual";
    this.talking = 0;
    this.talkBlend = 0;
    this.viseme = ["rest", 0];
    this.gaze = null;
    this.lastGaze = B.Vector3.Zero();
    this.armTargets = new Map();
    this.time = 0;
    this.paused = false;
    this.reduced = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    this.clip = null;
    this.transition = null;
    for (const group of this.groups.values()) {
      group.stop();
      group.enableBlending = false;
    }
    this.before = scene.onBeforeAnimationsObservable.add(() => this.restoreMorphs());
    this.after = scene.onAfterAnimationsObservable.add(() => this.update());
    this.visibility = () => this.applyPlayback();
    document.addEventListener("visibilitychange", this.visibility);
    this.setOutfit("casual");
    this.setGesture("idle", { duration: 0 });
  }

  setOutfit(name) {
    if (!["casual", "business"].includes(name)) return false;
    this.outfit = name;
    for (const mesh of this.meshes) {
      let node = mesh;
      while (node && !/^(casual|business)__/.test(node.name)) node = node.parent;
      if (node) mesh.setEnabled(node.name.startsWith(name + "__"));
    }
    return true;
  }

  setGesture(name, { duration = .36 } = {}) {
    const normalized = normalize(name);
    name = gestureAliases[normalized] ?? normalized;
    const next = this.groups.get(name);
    if (!next) return false;
    const old = this.clip;
    if (this.transition) this.transition.old.stop();
    this.transition = null;
    if (next === old) next.stop();
    const loop = ["idle", "talking"].includes(name);
    next.start(loop, 1);
    const seconds = this.reduced ? 0 : Math.max(0, duration);
    if (old && old !== next && seconds > 0) {
      next.setWeightForAllAnimatables(0);
      this.transition = { old, elapsed: 0, seconds };
    } else {
      if (old !== next) old?.stop();
      next.setWeightForAllAnimatables(1);
    }
    this.clip = next;
    this.applyPlayback();
    return true;
  }

  setExpression(name, intensity = 1) {
    const expression = expressions[normalize(name)];
    if (!expression) return false;
    this.expression = Object.fromEntries(Object.entries(expression).map(([key, value]) => [key, value * saturate(intensity)]));
    return true;
  }

  setMorph(name, value) {
    if (!this.morphs.has(name)) return false;
    if (value === null) this.manual.delete(name);
    else this.manual.set(name, saturate(value));
    return true;
  }

  setViseme(name, amount = 1) {
    const phoneme = normalize(name);
    this.viseme = [phoneme, saturate(amount)];
    return this.morphs.has("viseme_" + phoneme);
  }

  setTalking(value) { this.talking = saturate(value); }
  lookAt(target) { this.gaze = target?.clone() ?? null; }

  setHandTarget(side, target, { pole, duration = .65 } = {}) {
    if (!["left", "right"].includes(side)) return false;
    if (!target) return this.armTargets.delete(side);
    const palm = this.node("hand_" + side);
    if (!palm) return false;
    palm.computeWorldMatrix(true);
    this.armTargets.set(side, {
      start: palm.getAbsolutePosition().clone(),
      target: target.clone(),
      pole: pole?.clone(),
      elapsed: 0,
      duration: Math.max(.08, duration),
    });
    return true;
  }

  node(name) { return this.bones.get(name)?.getTransformNode(); }

  setReducedMotion(value) {
    this.reduced = Boolean(value);
    this.applyPlayback();
  }

  pause(value = true) {
    this.paused = Boolean(value);
    this.applyPlayback();
  }

  applyPlayback() {
    for (const clip of [this.clip, this.transition?.old]) {
      if (!clip) continue;
      if (this.paused || this.reduced || document.hidden) clip.pause();
      else clip.play(clip.loopAnimation);
    }
  }

  seek(seconds) {
    if (!this.clip) return;
    if (this.transition) {
      this.transition.old.stop();
      this.transition = null;
    }
    this.clip.setWeightForAllAnimatables(1);
    this.pause(true);
    this.restoreMorphs();
    const fps = this.clip.targetedAnimations[0]?.animation.framePerSecond ?? 30;
    const frame = Math.min(this.clip.to, this.clip.from + Math.max(0, seconds) * fps);
    this.clip.goToFrame(frame, false);
    // Paused weighted Animatables do not always apply their properties in the
    // frame they are sought. Evaluate the same public animation curves directly.
    for (const { animation, target } of this.clip.targetedAnimations) {
      const path = animation.targetPropertyPath;
      const leaf = path.at(-1);
      const owner = path.slice(0,-1).reduce((value, key) => value[key], target);
      owner[leaf] = animation.evaluate(frame);
    }
    this.time = Math.max(0, seconds);
    this.update(true);
  }

  restoreMorphs() {
    for (const entries of this.morphs.values()) {
      for (const state of entries) state.target.influence = state.base;
    }
  }

  update(seeking = false) {
    const active = !this.paused && !this.reduced && !document.hidden;
    const delta = active ? Math.min(.052, this.scene.getEngine().getDeltaTime() / 1000) : 0;
    this.time += delta;
    if (this.transition && active) {
      const { old, seconds } = this.transition;
      const value = smooth(saturate((this.transition.elapsed += delta) / seconds));
      old.setWeightForAllAnimatables(1 - value);
      this.clip.setWeightForAllAnimatables(value);
      if (value === 1) {
        old.stop();
        this.transition = null;
      }
    }
    this.talkBlend += (this.talking - this.talkBlend) * (active ? Math.min(1, delta * 11) : 1);
    const speech = this.talkBlend * (this.reduced ? .26 : .32 + .68 * Math.abs(Math.sin(this.time * 14)));
    const [phoneme, strength] = this.viseme;
    for (const [name, entries] of this.morphs) {
      let influence = this.expression[name] ?? 0;
      if (name === "viseme_" + phoneme) influence = Math.max(influence, strength);
      if (name === "viseme_ah" && strength === 0) influence = Math.max(influence, speech);
      if (name === "brows_raised") influence = Math.max(influence, .16 * speech);
      if (name === "cheek_raise") influence = Math.max(influence, .08 * speech);
      for (const state of entries) {
        if (!seeking && (this.paused || this.reduced)) state.target.influence = state.base;
        state.base = state.target.influence;
        state.target.influence = this.manual.get(name) ?? Math.max(state.base, influence);
      }
    }
    if (active || seeking) {
      if (this.gaze) this.updateGaze(delta || 1);
      for (const [side, state] of this.armTargets) this.updateArm(side, state, delta, seeking);
    }
  }

  updateGaze(delta) {
    const head = this.node("head");
    if (!head) return;
    const offset = this.gaze.subtract(head.getAbsolutePosition());
    if (Math.abs(offset.z) < .02 || offset.lengthSquared() < .0004) return;
    const clamp = (v, r) => Math.max(-r, Math.min(r, v));
    const next = new B.Vector3(clamp(Math.atan2(offset.y, Math.abs(offset.z)), .30),
      clamp(Math.atan2(offset.x, Math.abs(offset.z)), .45), 0);
    B.Vector3.LerpToRef(this.lastGaze, next, Math.min(1, 7 * delta), this.lastGaze);
    this.rotateWorld(head, B.Quaternion.RotationYawPitchRoll(this.lastGaze.y * .54, -this.lastGaze.x * .47, 0));
    const saccade = Math.sin(this.time * 3.1) > .985 ? .019 : 0;
    for (const side of ["left", "right"]) {
      this.rotateWorld(this.node("eye_" + side),
        B.Quaternion.RotationYawPitchRoll(this.lastGaze.y * .46 + saccade, -this.lastGaze.x * .53, 0));
    }
  }

  rotateWorld(node, rotation) {
    if (!node) return;
    const parentRotation = new B.Quaternion();
    if (node.parent) {
      node.parent.computeWorldMatrix(true).decompose(undefined, parentRotation);
    } else {
      parentRotation.copyFrom(B.Quaternion.Identity());
    }
    const local = parentRotation.conjugate().multiply(rotation).multiply(parentRotation);
    node.rotationQuaternion = local.multiply(node.rotationQuaternion ?? B.Quaternion.Identity());
    node.computeWorldMatrix(true);
  }

  updateArm(side, state, delta, seeking) {
    const upper = this.node("upper_arm_" + side);
    const lower = this.node("forearm_" + side);
    const hand = this.node("hand_" + side);
    if (!upper || !lower || !hand) return;
    for (const node of [upper, lower, hand]) node.computeWorldMatrix(true);
    const shoulder = upper.getAbsolutePosition().clone();
    const l1 = B.Vector3.Distance(shoulder, lower.getAbsolutePosition());
    const l2 = B.Vector3.Distance(lower.getAbsolutePosition(), hand.getAbsolutePosition());
    if (l1 < .03 || l2 < .03) return;
    state.elapsed += delta;
    const t = smooth(saturate((seeking ? this.time : state.elapsed) / state.duration));
    const wrist = B.Vector3.Lerp(state.start, state.target, t);
    wrist.y += .039 * Math.sin(Math.PI * t);
    const deltaWrist = wrist.subtract(shoulder);
    if (deltaWrist.lengthSquared() < .000001) return;
    const axis = deltaWrist.normalizeToNew();
    const distance = Math.min((l1 + l2) * .983, Math.max(Math.abs(l1 - l2) + .015, .085, deltaWrist.length()));
    const direction = state.pole?.subtract(shoulder) ?? new B.Vector3(side === "left" ? .6 : -.6, -1, .04);
    const bend = direction.subtract(axis.scale(B.Vector3.Dot(axis, direction))).normalize();
    if (bend.lengthSquared() < .001) return;
    const reach = (l1 * l1 - l2 * l2 + distance * distance) / (2 * distance);
    const elbow = shoulder.add(axis.scale(reach)).add(bend.scale(Math.sqrt(Math.max(0, l1 * l1 - reach * reach))));
    const finalWrist = shoulder.add(axis.scale(distance));
    const rotate = (node, oldDirection, desiredDirection) => {
      const turn = new B.Quaternion();
      B.Quaternion.FromUnitVectorsToRef(oldDirection.normalize(), desiredDirection.normalize(), turn);
      this.rotateWorld(node, turn);
    };
    rotate(upper, lower.getAbsolutePosition().subtract(shoulder), elbow.subtract(shoulder));
    lower.computeWorldMatrix(true);
    hand.computeWorldMatrix(true);
    const e = lower.getAbsolutePosition().clone();
    rotate(lower, hand.getAbsolutePosition().subtract(e), finalWrist.subtract(e));
  }

  stats() {
    const visible = this.meshes.filter(mesh => mesh.isEnabled());
    return {
      triangles: visible.reduce((sum, mesh) => sum + mesh.getTotalIndices() / 3, 0),
      draws: visible.reduce((sum, mesh) => sum + mesh.subMeshes.length, 0),
      textures: [...this.textures].reduce((bytes, t) => {
        const { width, height } = t.getSize();
        return bytes + width * height * 4 * 4 / 3;
      }, 0),
      fps: this.scene.getEngine().getFps(),
      clip: this.clip?.name,
      morphs: Object.fromEntries([...this.morphs].map(([name, targets]) => [
        name, Math.max(...targets.map(({ target }) => target.influence)),
      ])),
    };
  }

  dispose() {
    this.scene.onBeforeAnimationsObservable.remove(this.before);
    this.scene.onAfterAnimationsObservable.remove(this.after);
    document.removeEventListener("visibilitychange", this.visibility);
    for (const group of this.groups.values()) group.dispose();
    for (const node of this.nodes) node.dispose(true);
    for (const skeleton of this.skeletons) skeleton.dispose();
    for (const material of this.materials) material.dispose(true);
    for (const texture of this.textures) texture.dispose();
    this.groups.clear();
    this.morphs.clear();
  }
}
