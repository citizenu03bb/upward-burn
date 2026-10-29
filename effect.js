// SPDX-License-Identifier: GPL-3.0-or-later
// Shell.GLSLEffect implementation for Upward Burn (compatible with GNOME Shell 50)

import GObject from 'gi://GObject';
import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import Shell from 'gi://Shell';
import GLib from 'gi://GLib';

function loadShaderCode() {
    const fileUri = GLib.Uri.resolve_relative(
        import.meta.url,
        './shaders/fire_upward.frag',
        GLib.UriFlags.NONE
    );
    const [path] = GLib.filename_from_uri(fileUri);
    const [, bytes] = GLib.file_get_contents(path);
    const code = new TextDecoder().decode(bytes);

    const regex = RegExp('void main *\\(\\) *\\{([\\S\\s]+)\\}');
    const match = regex.exec(code);
    if (!match) {
        throw new Error('Failed to parse void main() in fire_upward.frag');
    }
    return [code.substring(0, match.index), match[1]];
}

const [declarations, mainBody] = loadShaderCode();

export const UpwardBurnShaderEffect = GObject.registerClass({
    GTypeName: 'UpwardBurnShaderEffect',
    Signals: {
        'end-animation': {},
    },
}, class UpwardBurnShaderEffect extends Shell.GLSLEffect {
    _progress = 0;
    _timeline = null;
    _working = false;

    _uProgress = null;
    _uPadding = null;
    _uIsFullscreen = null;
    _uDuration = null;
    _uSize = null;
    _uScale = null;
    _uMovementSpeed = null;
    _uSeed = null;
    _uGradient1 = null;
    _uGradient2 = null;
    _uGradient3 = null;
    _uGradient4 = null;
    _uGradient5 = null;

    _init() {
        super._init();
    }

    vfunc_build_pipeline() {
        this.add_glsl_snippet(
            Cogl.SnippetHook.FRAGMENT,
            declarations,
            mainBody,
            true
        );
    }

    vfunc_paint_target(...params) {
        try {
            const pipeline = this.get_pipeline();
            if (pipeline) {
                pipeline.set_blend(
                    'RGBA = ADD (SRC_COLOR * (SRC_COLOR[A]), DST_COLOR * (1-SRC_COLOR[A]))'
                );
            }
            if (this._uProgress !== null && this._uProgress !== undefined) {
                this.set_uniform_float(this._uProgress, 1, [this._progress]);
            }
        } catch (e) {
            console.error('[UpwardBurn] Paint target error: ' + e);
        }
        super.vfunc_paint_target(...params);
    }

    set_uniform_float(handle, n_components, values) {
        if (handle === null || handle === undefined || handle < 0)
            return;
        super.set_uniform_float(handle, n_components, values.slice(0, n_components));
    }

    beginAnimation(actor, durationMs = 450) {
        this.stopAnimation();

        this._uProgress = this.get_uniform_location('uProgress');
        this._uPadding = this.get_uniform_location('uPadding');
        this._uIsFullscreen = this.get_uniform_location('uIsFullscreen');
        this._uDuration = this.get_uniform_location('uDuration');
        this._uSize = this.get_uniform_location('uSize');
        this._uScale = this.get_uniform_location('uScale');
        this._uMovementSpeed = this.get_uniform_location('uMovementSpeed');
        this._uSeed = this.get_uniform_location('uSeed');

        this._uGradient1 = this.get_uniform_location('uGradient1');
        this._uGradient2 = this.get_uniform_location('uGradient2');
        this._uGradient3 = this.get_uniform_location('uGradient3');
        this._uGradient4 = this.get_uniform_location('uGradient4');
        this._uGradient5 = this.get_uniform_location('uGradient5');

        this._progress = 0;
        this._timeline = new Clutter.Timeline({ actor, duration: durationMs });
        if (this._timeline.set_actor) {
            this._timeline.set_actor(actor);
        }

        this._timeline.connect('new-frame', (t) => {
            this._progress = t.get_progress();
            this.queue_repaint();
        });

        this._timeline.connect('stopped', () => {
            this.emit('end-animation');
        });

        // Set static uniforms
        const frameRect = actor.meta_window ? actor.meta_window.get_frame_rect() : null;
        const padding = frameRect ? Math.max(0.0, (actor.width - frameRect.width) / 2) : 0.0;
        const isFullscreen = actor.meta_window ? Boolean(actor.meta_window.fullscreen) : false;

        this.set_uniform_float(this._uPadding, 1, [padding]);
        this.set_uniform_float(this._uIsFullscreen, 1, [isFullscreen ? 1.0 : 0.0]);
        this.set_uniform_float(this._uDuration, 1, [durationMs * 0.001]);
        this.set_uniform_float(this._uSize, 2, [actor.width, actor.height]);
        this.set_uniform_float(this._uScale, 1, [1.0]);
        this.set_uniform_float(this._uMovementSpeed, 1, [0.5]);
        this.set_uniform_float(this._uSeed, 1, [Math.random()]);

        // Compiz fire color palette
        this.set_uniform_float(this._uGradient1, 4, [0.3, 0.2, 0.1, 0.0]);
        this.set_uniform_float(this._uGradient2, 4, [0.705, 0.215, 0.117, 0.7]);
        this.set_uniform_float(this._uGradient3, 4, [1.0, 0.3, 0.15, 0.9]);
        this.set_uniform_float(this._uGradient4, 4, [1.0, 0.65, 0.1, 1.0]);
        this.set_uniform_float(this._uGradient5, 4, [1.0, 1.0, 1.0, 1.0]);

        if (!this._working && typeof global !== 'undefined' && global.begin_work) {
            this._working = true;
            global.begin_work();
        }

        this._timeline.start();
    }

    stopAnimation() {
        if (this._timeline) {
            if (this._timeline.is_playing()) {
                this._timeline.stop();
            }
            this._timeline = null;
        }

        if (this._working && typeof global !== 'undefined' && global.end_work) {
            this._working = false;
            global.end_work();
        }
    }
});
