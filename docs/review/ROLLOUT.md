# Shared experience rollout · issue #24

Start with `npm ci` and `npm run dev`, then open the app at `http://localhost:3000/`. Playground can play an existing fixture and links to creation tasks. Laboratory groups the six existing experiment URLs by concept. The theme control is always in the site header and shares its saved choice with the instrument prototype.

| Surface | Experimental | Analogue Studio |
| --- | --- | --- |
| Playground desktop | [Light](rollout/playground-light-desktop.png) | [Dark](rollout/playground-dark-desktop.png) |
| Playground phone | [Light](rollout/playground-light-phone.png) | [Dark](rollout/playground-dark-phone.png) |
| Oscillators desktop | [Light](rollout/oscillators-light-desktop.png) | [Dark](rollout/oscillators-dark-desktop.png) |
| Oscillators phone | [Light](rollout/oscillators-light-phone.png) | [Dark](rollout/oscillators-dark-phone.png) |
| Sound Factory desktop | [Light](rollout/factory-light-desktop.png) | [Dark](rollout/factory-dark-desktop.png) |
| Sound Factory phone | [Light](rollout/factory-light-phone.png) | [Dark](rollout/factory-dark-phone.png) |

The shell uses square-edged tactile controls, a recessed plot, and a reading area for optional explanations. Oscillators, Microscope and Granular put transport before the plots. The Factory, Anatomy and Genres retain their own pad, arrangement and comparison layouts. Reset actions keep their experiment-specific scope and labels.

## Review

1. Play the Playground fixture. Switch finishes while playing and then Stop.
2. Choose Laboratory and follow any of the six experiments. Check that the selected theme follows the navigation, including into the review prototype.
3. On Oscillators, move pitch with the arrow keys and reveal the explanation one layer at a time. In Sound Factory, try the demo or record on HTTPS or localhost, edit a step and reset.
4. Return to System and change the OS preference. Check focus visibility and narrow-screen layout on a physical device.

The repository tests cover existing DSP, recording lifecycle and relative Pages assets. Browser checks cover both finishes at 320, 390, 768 and 1440 px. The browser uses a simulated microphone. A physical handset and assistive technology are still useful for reviewing the interactions.

The pad grid uses two columns on narrow phones for wider targets. In the step editor, a thicker edge starts each beat, active steps have both a filled marker and an active surface, and the playhead uses an inset line so keyboard focus has its own outer outline. The controls keep the approved semantic colours in both finishes.
