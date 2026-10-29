// SPDX-License-Identifier: GPL-3.0-or-later
// Upward Burn: Bottom-to-top fire exit animation for ddterm

import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import GLib from 'gi://GLib';
import { UpwardBurnShaderEffect } from './effect.js';

export default class UpwardBurnExtension extends Extension {
    _origShouldAnimateActor = null;
    _activeEffects = new Set();

    enable() {
        console.log('[UpwardBurn] Enabling Upward Burn extension');

        this._origShouldAnimateActor = Main.wm._shouldAnimateActor;
        const extensionThis = this;

        Main.wm._shouldAnimateActor = function(actor, types) {
            const stack = (new Error()).stack || '';
            const forClosing = stack.includes('_destroyWindow@');

            if (forClosing && extensionThis._isTargetWindow(actor)) {
                console.log('[UpwardBurn] Intercepting closing target window: ' + actor.meta_window?.get_wm_class());

                const origEase = actor.ease;
                actor.ease = function(...params) {
                    actor.ease = origEase;
                    extensionThis._animateWindow(actor);
                };

                return true;
            }

            return extensionThis._origShouldAnimateActor.apply(this, [actor, types]);
        };
    }

    disable() {
        console.log('[UpwardBurn] Disabling Upward Burn extension');

        if (this._origShouldAnimateActor) {
            Main.wm._shouldAnimateActor = this._origShouldAnimateActor;
            this._origShouldAnimateActor = null;
        }

        for (const cleanup of this._activeEffects) {
            try {
                cleanup();
            } catch (e) {
                // ignore
            }
        }
        this._activeEffects.clear();
    }

    _isTargetWindow(actor) {
        if (!actor || !actor.meta_window)
            return false;

        const wmClass = actor.meta_window.get_wm_class?.();
        const wmInstance = actor.meta_window.get_wm_class_instance?.();
        const gtkId = actor.meta_window.get_gtk_application_id?.();

        const targets = [wmClass, wmInstance, gtkId]
            .filter(Boolean)
            .map(s => String(s).toLowerCase());

        return targets.some(s => s.includes('ddterm'));
    }

    _animateWindow(actor) {
        const effect = new UpwardBurnShaderEffect();
        actor.add_effect_with_name('upward-burn-effect', effect);

        actor.opacity = 255;
        actor.scale_x = 1.0;
        actor.scale_y = 1.0;

        let isCleanedUp = false;
        let destroyId = 0;
        let timeoutId = 0;

        const cleanup = () => {
            if (isCleanedUp)
                return;
            isCleanedUp = true;
            this._activeEffects.delete(cleanup);

            if (timeoutId) {
                GLib.Source.remove(timeoutId);
                timeoutId = 0;
            }

            if (destroyId && actor) {
                try {
                    actor.disconnect(destroyId);
                } catch (e) {}
                destroyId = 0;
            }

            effect.stopAnimation();

            try {
                actor.remove_effect(effect);
            } catch (e) {
                // Actor might be already disposed
            }

            // Tell Mutter window destruction is complete
            Main.wm._destroyWindowDone(global.window_manager, actor);
        };

        this._activeEffects.add(cleanup);

        destroyId = actor.connect('destroy', () => {
            cleanup();
        });

        const endId = effect.connect('end-animation', () => {
            effect.disconnect(endId);
            cleanup();
        });

        // Safety fallback: ensure Mutter is never blocked if timeline or shader stalls
        timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 600, () => {
            timeoutId = 0;
            cleanup();
            return GLib.SOURCE_REMOVE;
        });

        // 450ms snappy animation
        effect.beginAnimation(actor, 450);
    }
}
