# Night Shift design review

The original game and mobile port were reviewed for the fixed-office loop, two-sided defenses, CCTV, escalating nights, power loss, dispatch timing, and sound. The linked HTML5 project describes itself as a decompilation and recompilation of the original game. Night Shift uses its own implementation, routes, timing, dialogue, and media. [Linked HTML5 port](https://github.com/sussygamedeveloper/FNAF1) · [Office orientation](https://gamefaqs.gamespot.com/pc/827431-five-nights-at-freddys/faqs/75451/orientation)

| Element | Five Nights at Freddy’s reference | Night Shift implementation |
| --- | --- | --- |
| View and defenses | Stationary player starts facing the desk and pans toward either entrance. Lights and shutters are local controls. | The desk is the natural midpoint. Touch players can drag continuously or tap at the edges to move in steps. Desktop players can pan with the pointer or keys. A shutter blocks the doorway while leaving its inspection window available. |
| Surveillance | Eleven feeds, including an audio-only room. The monitor blocks the office, and static covers feed changes. | Eleven park feeds with an audio-only maintenance bay, a YOU marker for South Outpost and stable camera positions. The raptor is glimpsed through bars. The rex head comes out of the shed's black opening in stages. Static covers cuts so an animal changes position without a telltale slide. |
| Power | Baseline draw plus power used by defenses and cameras. | Aux power runs the fan and monitor. Lights and shutters increase the draw, and a blocked charge makes a physical impact. At zero, the shutters retract, the monitor drops, and the clock keeps running. |
| West patrol | A frequent patrol appears at the left entrance. | Velociraptor takes the holding pen, visitor center or tour road route toward the west checkpoint. |
| East patrol | A separate patrol follows east rooms and can sometimes be heard in the audio-only room. | Dilophosaurus moves through Maintenance and the service road to the east checkpoint. Contact there can leave a short visual obstruction. |
| Rush threat | The watched enclosure shows escalating activity before a sudden run. | The T. rex comes forward in its holding shed when it goes unchecked. Its rush moves through the visitor center, tour road and west checkpoint. Checks can hold it back. A blocked rex retraces the same connected rooms as it withdraws. |
| Late threat | Another predator advances with less obvious visual cues on later nights. | Carnotaurus follows the freight tunnel and maintenance wing. If it reaches the east wall, monitor and shutter noise can draw it in. |
| Office sound | The fan is a steady reference point, with discrete camera, room, and attack cues. | Recorded fan and light rain sit under the corridor cues. The CRT, shutters, and concrete footsteps are edited field recordings. An animal can slip in while the monitor is up and be heard inside before the display comes down. |
| Outage | Freddy appears during the blackout, a tune plays, and a silence precedes a possible scare. Dawn can interrupt it. | The office and open doorways remain barely visible after the fan stops. The nearest active doorway threat, or another available animal, is visible as a faint outline and a pinpoint eye reflection with the toy-box melody. The reflection and music cut together, leaving silence before the full-scene lunge and signal loss. |
| Campaign and exit | Five escalating nights. Early calls establish the job and later calls build dread. | New game, Continue and Settings are the title-screen actions. Five site reports build toward InGen field payroll and end credits with John Williams's score. The archive, roster and Free Play are in Settings. |

[Office lights, threat roles, and camera routes](https://steamcommunity.com/sharedfiles/filedetails/?id=332302373) · [Night-by-night walkthrough](https://strategywiki.org/wiki/Five_Nights_at_Freddy%27s/Walkthrough) · [Soundscape reference](https://github.com/CeriW/fnaf1-ai-simulator/blob/master/research/how-sound-works.md)

## Synchronization

The same simulation transition drives audio, rendering, and the tree message. The compact replies and measured round trip let delayed cues start closer to their matching audio. Lamps and shutter states persist on their respective sides. The tree stays dark during the outage and flashes at impact. The charge effect follows the onset times of the recorded run. Local controls and the countdown continue through a connection loss.

## Sound cues

| Moment | Audible result |
| --- | --- |
| Title or menu transition | An opening-day broadcast made from “Journey to the Island” cuts through the existing low hum. A short recorded CRT click plays when leaving or entering a menu. |
| Beginning of a shift | A handset click precedes the site report and a short cutover closes the line. The call can be dismissed and resumes from the same point after a pause. A main-grid flicker cuts equipment sound and leaves the handset live. |
| Powered office and CCTV | The fan is loudest in the office and recedes behind the monitor. Raising, dropping and switching the monitor each have a brief hardware cue. The auxiliary reserve depletes with the active controls. |
| Hall activity | Each shutter command plays one cue. A running T. rex, a blocked impact and breathing around the wall sound spatially distinct from normal controls. |
| Auxiliary blackout | The equipment bed stops. The wind-up theme starts with the glimpse inside a doorway, then cuts before the strike. |
| Strike and loss | A short animal sound and recorded impact coincide with the reveal. Static replaces the picture and the loss screen has no score. |
