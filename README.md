# Upward Burn

A GNOME Shell extension that adds a snappy bottom-to-top fire exit animation specifically for **ddterm** (Drop Down Terminal).

## Features

- **Bottom-to-Top Flame Dynamic**: Burns upwards from bottom to top as the drop-down terminal closes.
- **Snappy Timing**: 450 ms animation tuned to drop-down terminal closing speed.
- **Fail-Safe Mechanism**: Includes fallback safety timers so Mutter window destruction is never trapped or frozen.
- **Wayland Compatible**: Runs natively on GNOME Shell 45+ / 50 on Wayland.

## Architecture

- `extension.js`: Intercepts `ddterm` window destruction via `Main.wm._shouldAnimateActor` and hooks the ease transition.
- `effect.js`: Custom `Shell.GLSLEffect` driving animation uniforms and timeline progression with `Clutter.Timeline`.
- `shaders/fire_upward.frag`: GLSL fragment shader rendering the flame dynamics, turbulence, and fire color ramp.

## Development & Installation

Symlink this directory to GNOME Shell's extensions directory:

```bash
ln -s "$(pwd)" ~/.local/share/gnome-shell/extensions/upward-burn@citizenu03bb.github.io
```

Enable the extension:

```bash
gnome-extensions enable upward-burn@citizenu03bb.github.io
```

Note: On Wayland, changes to imported JavaScript modules require a session restart (log out and log back in) to clear GJS's in-memory module cache.
