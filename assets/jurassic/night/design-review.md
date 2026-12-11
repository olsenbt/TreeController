# Night Shift design review

The original game and mobile port were reviewed for the fixed-office loop, two-sided defenses, CCTV, escalating nights, power loss, dispatch timing, and sound. The linked HTML5 project describes itself as a decompilation and recompilation of the original game. Night Shift uses its own implementation, routes, timing, dialogue, and media. [Linked HTML5 port](https://github.com/sussygamedeveloper/FNAF1) · [Office orientation](https://gamefaqs.gamespot.com/pc/827431-five-nights-at-freddys/faqs/75451/orientation)

| Element | Five Nights at Freddy’s reference | Night Shift implementation |
| --- | --- | --- |
| View and defenses | Stationary player pans between two entrances. Lights and shutters are local controls. | Pan with touch or the mouse. Tap the light or shutter on either side. The fixed corridor image stays put as it lights up. An inspection window stays visible alongside a closed shutter. |
| Surveillance | Eleven feeds, including an audio-only room. The monitor blocks the office, and static covers feed changes. | Eleven park feeds with an audio-only maintenance bay, stable camera placement, and an amber YOU marker for South Outpost. Static covers cuts so an animal changes position without a telltale slide. |
| Power | Baseline draw plus power used by defenses and cameras. | Aux power runs the fan and monitor. Lights and shutters increase the draw, and a blocked charge makes a physical impact. At zero, the shutters retract, the monitor drops, and the clock keeps running. |
| West patrol | A frequent patrol appears at the left entrance. | Velociraptor takes the holding pen, visitor center or tour road route toward the west checkpoint. |
| East patrol | A separate patrol follows east rooms and can sometimes be heard in the audio-only room. | Dilophosaurus moves through Maintenance and the service road to the east checkpoint. Contact there can leave a short visual obstruction. |
| Rush threat | The watched enclosure shows escalating activity before a sudden run. | The T. rex comes forward in its holding shed when it goes unchecked. Its rush moves through the visitor center, tour road and west checkpoint. Checks can hold it back. |
| Late threat | Another predator advances with less obvious visual cues on later nights. | Carnotaurus follows the freight tunnel and maintenance wing. If it reaches the east wall, monitor and shutter noise can draw it in. |
| Office sound | The fan is a steady reference point, with discrete camera, room, and attack cues. | Recorded fan and light rain sit under the corridor cues. The CRT, shutters, and concrete footsteps are edited field recordings. There is no looping score during powered play. |
| Outage | Freddy appears during the blackout, a tune plays, and a silence precedes a possible scare. Dawn can interrupt it. | The office and open doorways remain barely visible after the fan stops. The nearest active doorway threat, or another available animal, emerges with the toy-box melody. The light and music fade, leaving a silent beat before a fast, brighter full-scene lunge and signal loss. |
| Campaign and exit | Five escalating nights. Early calls establish the job and later calls build dread. | Five nights, five in-universe site reports, a final pay statement, and a full-viewport terminal that can exit back to Advent. |

[Office lights, threat roles, and camera routes](https://steamcommunity.com/sharedfiles/filedetails/?id=332302373) · [Night-by-night walkthrough](https://strategywiki.org/wiki/Five_Nights_at_Freddy%27s/Walkthrough) · [Soundscape reference](https://github.com/CeriW/fnaf1-ai-simulator/blob/master/research/how-sound-works.md)

## Synchronization

The same simulation transition drives audio, rendering, and the tree message. Messages carry cue age so a delayed request can pick up at the correct point in its effect. The tree stays dark during the outage and flashes at the lunge, rather than on the preceding shadow reveal. The charge effect uses the onset times from the recorded run. The countdown and controls continue locally if the controller disconnects.
