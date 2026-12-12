# Night Shift design review

The review covers the HTML5 build, movement opportunities, the fixed office, monitor operation, power failure, and the soundscape. The HTML entry point loads the recompiled game runtime. Night Shift uses original routes, interval values, dialogue, and artwork. [HTML5 entry point](https://github.com/sussygamedeveloper/FNAF1/blob/main/index.html) · [Movement opportunities](https://technicalfnaf.fandom.com/wiki/Movement_Opportunities_%28Fnaf_1%29)

| Element | Five Nights at Freddy’s reference | Night Shift implementation |
| --- | --- | --- |
| View and defenses | Stationary player starts facing the desk and pans toward either entrance. Lights and shutters are local controls. | The desk is the natural midpoint. Touch players can drag continuously or tap at the edges to move in steps. Desktop players can pan with the pointer or keys. A shutter blocks the doorway while leaving its inspection window available. |
| Surveillance | Eleven feeds, including an audio-only room. The monitor blocks the office, and static covers feed changes. | Move the mouse onto the lower-center monitor tab to raise or lower the display. Touch supports a tap or swipe. Each lens pans slowly while the console and map stay fixed. The transfer gate covers all three animals, and a YOU marker identifies the office. Static obscures cuts. |
| Movement chances | Characters get rolls on individual clocks against their current aggression. | In six-minute shifts, Velociraptor rolls every 6.3 seconds, Dilophosaurus every 7.4, Carnotaurus every 8.1, and T. rex every 5.7. Rolls from 1 to 20 pass at or below the current level. Activity increases on an hourly schedule for each species. Custom Night holds the configured levels. Level zero holds a dormant species in place. |
| Power | Baseline draw plus power used by defenses and cameras. | The reserve runs the fan and monitor. Lights and shutters increase the draw, and a blocked charge makes a physical impact. At zero, the shutters retract, the monitor drops, and the clock keeps running. |
| West patrol | A frequent patrol appears at the left entrance. | Velociraptor leaves the shared transfer pens for the visitor center, then uses the west tour road or cuts through the power station. |
| East patrol | A separate patrol follows east rooms and can sometimes be heard in the audio-only room. | Dilophosaurus takes the quarantine annex and east service road, with a detour through the audio-only maintenance bay. Its presence can briefly obscure the road camera. |
| Rush threat | The watched enclosure shows escalating activity before a sudden run. | The T. rex advances toward the opening in its separate shed on successful unattended rolls. A steady picture from CAM 02 holds its position for ten seconds after the last check. Its animated run is visible on the tour road and west checkpoint. A blocked rex retraces the run. |
| Late threat | Another predator advances with less obvious visual cues on later nights. | Carnotaurus leaves the pens through the freight tunnel and maintenance bay toward the east wall. A live view of its current node can hold its patrol. Monitor and shutter noise draw it in during an outpost investigation. |
| Office sound | The fan is a steady reference point, with discrete camera, room, and attack cues. | Recorded fan and light rain sit under the corridor cues. The CRT, shutters, and concrete footsteps are edited field recordings. An animal can slip in while the monitor is up and be heard inside before the display comes down. |
| Outage | Freddy appears during the blackout, a tune plays, and a silence precedes a possible scare. Dawn can interrupt it. | The office and open doorways remain barely visible after the fan stops. A breaker snaps and the fan winds down. A T. rex appears in the west doorway with a pinpoint eye reflection and a drifting sequence of tones. The reflection and music cut together, leaving silence before the full-scene lunge and signal loss. |
| Campaign and exit | Five escalating nights. Early calls establish the job and later calls build dread. | New game, Continue and Settings are the title-screen actions. Four recorded calls accompany active shifts. Night Five opens on a silent phone line and ends with InGen field payroll. The archive, roster and Free Play are in Settings. |

[Office lights, threat roles, and camera routes](https://steamcommunity.com/sharedfiles/filedetails/?id=332302373) · [Night-by-night walkthrough](https://strategywiki.org/wiki/Five_Nights_at_Freddy%27s/Walkthrough) · [Soundscape reference](https://github.com/CeriW/fnaf1-ai-simulator/blob/master/research/how-sound-works.md)

## Synchronization

The same simulation transition drives audio, rendering, and the tree message. The compact replies and measured round trip let delayed cues start closer to their matching audio. The lamp circuit serves one side at a time. Shutters operate independently. The tree stays dark during the outage and flashes at impact. The charge effect follows the onset times of the recorded run. Local controls and the countdown continue through a connection loss.

## Sound cues

| Moment | Audible result |
| --- | --- |
| Title or menu transition | An opening-day broadcast made from “Journey to the Island” cuts through the existing low hum. A short recorded CRT click plays when leaving or entering a menu. |
| Beginning of a shift | On Nights 1–4 the phone rings twice, the operator recording plays, and the handset clicks. Pausing preserves the playhead during both the rings and the call. The shift starts at midnight with all controls available. |
| Powered office and CCTV | The fan is loudest in the office and recedes behind the monitor. Raising, dropping and switching the monitor each have a brief hardware cue. The auxiliary reserve depletes with the active controls. |
| Hall activity | An approaching animal taps or rasps at the entrance. The light triggers a sting once per encounter. A closed shutter produces an impact, scratching and retreating footsteps. A breach produces breathing and disables the local panel. |
| Auxiliary blackout | The equipment bed stops. A pitch sweep and breaker noise give way to heavy footsteps. Drifting tones accompany the animal at the door and cut to silence before the strike. |
| Strike and loss | A close-range lunge mixes a pitched species roar with a metal impact. Static cuts to a recovery image of the missing operator's uniform and radio. |
