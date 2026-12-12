# Night Shift design review

The activity schedule and patrol rolls below use the mechanics sheet supplied for this review. The park retains its camera network, nine-minute standard shift, recorded operator calls, dinosaur calls, and existing species roles. A standard hour lasts 90 seconds. Shorter and longer shifts scale patrol intervals by the square root of the duration ratio.

## Standard campaign

| Night | Velociraptor | Dilophosaurus | Carnotaurus | T. rex |
| --- | ---: | ---: | ---: | ---: |
| 1 | 0 | 0 | 0 | 0 |
| 2 | 3 | 1 | 0 | 1 |
| 3 | 0 | 5 | 1 | 2 |
| 4 | 2 | 4 | 1 or 2 | 6 |
| 5 | 5 | 7 | 3 | 5 |
| 6 | 10 | 12 | 4 | 6 |

The raptor gains one level at 2 AM. At 3 and 4 AM the raptor, Dilophosaurus and T. rex each gain another level. Carnotaurus holds its starting level. Night 4 chooses its starting value once from the shift seed. Custom Night holds every configured level for the entire shift.

## What the operator can observe

| System | Behavior |
| --- | --- |
| Patrols | The raptor rolls every 4.97 seconds, Dilophosaurus every 4.98, Carnotaurus every 3.02 and T. rex every 5.01. A roll of 1–20 must be at or below the current activity level. The call never suspends these clocks. |
| Cameras | Three species start in the transfer compound. T. rex starts in isolation. The ordinary patrols keep moving while watched. Movement can interrupt a particular feed for 2.7–5 seconds even if the operator switches away and back. |
| Doorways | A predator leaves camera coverage for a blind spot. Its next successful roll tests the shutter once the motor has stopped. Arrival and departure cut that lamp. A sealed west shutter sends the raptor to the visitor center. A sealed east shutter sends Dilophosaurus back to the service road. Either animal can wait through many unsuccessful rolls. |
| Breach | A missed defense disables that panel and leaves the predator inside. The operator can still reach dawn with the monitor down. A 30-second timeout starts when both an intruder and a raised monitor are present. The attack and scream start together when the monitor finishes lowering, whether lowered by hand or forced. |
| Feeding bay | CAM 07 carries sound only. Dilophosaurus makes irregular metallic noises that reach the office at a lower volume. Carnotaurus produces a drifting tone in the same room. |
| Carnotaurus | The stalker waits for both patrols to leave. A steady view cancels its pending advance. Its growl tracks progress from the freight tunnel to the east checkpoint. It stays outside the hallway light. At CAM 10 it can slip in on a successful roll when the operator watches another channel. A sealed east shutter drives it back. Once inside it checks for an attack each second the monitor is down. |
| T. rex | Any raised monitor delays escape. Lowering it leaves a variable cooldown. After the gate opens and the enclosure empties, CAM 05 can shorten the time to impact to 1.67 seconds. Otherwise the final 5.05 seconds of the 25-second escape are audible. A blocked charge costs 1, 6, 11, 16 percent and so on. Its charge can overlap a west patrol. |
| Foreign transmission | A rare interruption on CAM 11 follows the operator into the office. Raise the monitor again within five seconds to clear the image. Free Play includes a safe preview. |
| Blackout | Power loss releases both shutters and disables lamps and CCTV. The first two stages each have a 20 percent chance of ending every five seconds and last at most 20 seconds. Drifting notes accompany the T. rex before a final silent interval. Dawn still counts. |

## Synchronization

The same simulation transition drives audio, rendering, and the tree message. The compact replies and measured round trip let delayed cues start closer to their matching audio. The lamp circuit serves one side at a time. Shutters operate independently. The tree dims at power loss, briefly lights the west side during the eye reflection, and goes dark again before impact. Reduced motion softens danger cues and holds the eye reflection steady. The charge effect follows the onset times of the recorded run. Local controls and the countdown continue through a connection loss.

## Sound cues

| Moment | Audible result |
| --- | --- |
| Title or menu transition | An opening-day broadcast made from “Journey to the Island” cuts through the existing low hum. A short recorded CRT click plays when leaving or entering a menu. |
| Beginning of a shift | On Nights 1–4 the phone rings twice, the operator recording plays, and the handset clicks. Pausing preserves the playhead during both the rings and the call. The shift starts at midnight with all controls available. |
| Powered office and CCTV | The fan is loudest in the office and recedes behind the monitor. Raising, dropping and switching the monitor each have a brief hardware cue. The auxiliary reserve depletes with the active controls. |
| Hall activity | Footsteps signal a nearby patrol. The animal waits quietly at the door. The lamp hums and triggers a sting once per encounter. Retreat is silent. After entry, the local switches click without responding and faint breathing can occur every five seconds. The T. rex pounds on a sealed shutter. |
| Auxiliary blackout | The equipment bed stops. The supplied power-failure recording plays under heavy footsteps. Drifting tones accompany the animal at the door and cut to silence before the strike. |
| Strike and loss | The lunge and 790 ms scream start on the same frame. The T. rex charges from the west or appears out of darkness after an outage. Static cuts to a recovery image of the missing operator's uniform and radio. |
