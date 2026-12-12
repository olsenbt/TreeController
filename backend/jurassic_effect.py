"""Render Jurassic Park on mapped pixels without switching physical circuits."""

from argparse import ArgumentParser
from bisect import bisect_right
import json
from math import atan2, cos, exp, hypot, pi, sin, tau
from pathlib import Path
from time import monotonic

from frame_clips import play
from led_map import read_positions

SCRIPT = 'advent_jurassic'
SECTORS = ('fences','cameras','lighting','comms','sensors','helipad')
WARM = (255,190,91)
WHITE = (235,247,255)
RED = (236,35,15)
BLUE = (55,127,232)
GREEN = (86,202,70)
CYAN = (62,198,244)
PURPLE = (116,58,170)
# Onsets in the T. rex charge recording before scaling to the encounter length.
CHARGE_ONSETS = (.05, .40, .95, 1.45, 2.0, 2.5, 3.05, 3.6, 4.1, 4.7)
PALETTES = {
    'brachiosaurus':(110,179,77),'triceratops':(181,108,53),'gallimimus':(243,177,67),
    'parasaurolophus':(45,199,169),'dilophosaurus':(180,230,44),'stegosaurus':(224,120,48),
    'ankylosaurus':(141,132,70),'rex':WARM,'raptor':GREEN,'spinosaurus':(234,75,34),
    'carnotaurus':RED,'compy':(145,232,57),'pteranodon':(125,164,194),'mosasaurus':CYAN,
}


def clip(value):
    return max(0.,min(1.,value))


def wave(value):
    return .5+.5*sin(value)


def wrap(angle):
    return (angle+pi)%tau-pi


def ridge(distance,width):
    return max(0.,1-abs(distance)/width)**2


def tint(color,amount):
    return [channel*amount for channel in color]


def add(base,color,amount):
    if amount > 0:
        for channel in range(3):
            base[channel] += color[channel]*amount


def map_points(points):
    cx=sum(x for x,_,_ in points)/len(points)
    cz=sum(z for _,_,z in points)/len(points)
    minimum=min(y for _,y,_ in points)
    span=max(y for _,y,_ in points)-minimum or 1
    radius=max(hypot(x-cx,z-cz) for x,_,z in points) or 1
    for index,(x,y,z) in enumerate(points):
        x,z=(x-cx)/radius,(z-cz)/radius
        y=(y-minimum)/span
        angle=atan2(x,z)
        yield x,y,z,angle,hypot(x,z),index*2.399963, int(((angle+pi)/tau)*len(SECTORS))%len(SECTORS)


def eyes(pixel,angle,height):
    _,y,_,theta,_,_,_ = pixel
    distance=min(abs(wrap(theta-angle-.20)),abs(wrap(theta-angle+.20)))
    return ridge(hypot(distance*.35,y-height),.16)


def cone(pixel,beam):
    # The lamp sits in front of the mapped tree. A small vertical falloff gives the beam depth.
    x,y,z,_,_,_,_=pixel
    dx,dz=x*.86,z+1.46
    axis=beam['angle']
    if abs(axis)>1.20:
        return ridge(wrap(atan2(x,z)-axis),beam['width'])*(1-abs(y-.51)*.58)
    direction=atan2(dx,dz)
    spread=.08+beam['width']*.59
    return ridge(wrap(direction-axis*.66),spread)*(1-abs(y-.51)*.72)


def jungle(pixel,t,dim=1):
    x,y,z,angle,_,grain,_=pixel
    canopy=wave(angle*3+y*9-.62*t)*wave(x*8+z*6+t*.37)
    base=tint((47,107,43),dim*(.42+.44*wave(y*7+angle+t*.28)))
    add(base,WARM,dim*.55*canopy**2*(.26+.74*y))
    add(base,(113,214,86),dim*.19*wave(grain+angle-.76*t)**14)
    return base


def rain(pixel,t,storm=False,cyclone=False):
    x,y,z,angle,_,grain,_=pixel
    fall=(y*1.14+t*(1.57 if storm else .94)+grain*.37+(angle*2 if cyclone else 0))%1
    column=wave(x*48+z*19-grain*.11+(.85*t if cyclone else 0))
    return .10+.86*ridge(fall-.43,.16)*column**2


def display(key,pixel,t):
    x,y,z,angle,_,grain,_=pixel
    if key == 'amber':
        core = 1-.91*ridge(hypot(x*.65,y-.49),.26)*(.58+.42*wave(angle*3))
        return tint(WARM,core*(.34+.51*wave(y*5+angle*.6+t*.65)))
    if key == 'sunset':
        base=tint(PURPLE,.42+.67*y)
        add(base,WARM,(1-y)*(.74+.12*wave(t*.45+x*5)))
        return base
    if key == 'storm':
        return tint(BLUE,.22+.79*rain(pixel,t,True))
    if key == 'territory':
        base=jungle(pixel,t,.24)
        for heading in (t*.66,t*-.44+2.5):
            add(base,GREEN,.72*eyes(pixel,heading,.55))
        return base
    if key == 'emergency':
        return tint(RED,.095+.66*wave(angle-t*.93)**6)
    if key == 'ocean':
        return tint(CYAN,.12+.47*wave(15*y+7*x-1.2*t)*wave(9*z-12*y+.74*t))
    if key == 'christmas':
        return tint((RED,GREEN,WARM)[int((y*8+angle*.30+t*.35)%3)],.53+.36*wave(grain+t*1.45))
    return jungle(pixel,t)


def animal_light(key,pixel,t,age,animated=True):
    x,y,z,angle,radius,grain,_=pixel
    flow=wave(angle*3+y*8-t*.92)
    color=PALETTES.get(key,GREEN)
    base=jungle(pixel,t,.22)
    if key == 'brachiosaurus':
        rise=min(.9,.16+age*.13) if animated else .55+.41*wave(t*.58)
        add(base,color,.48+.55*ridge(y-rise,.32)); add(base,WARM,.66*ridge(y-rise-.13,.26))
    elif key == 'triceratops':
        add(base,color,.22+.42*wave(t*1.9+y*2))
        add(base,WARM,.85*ridge(y-(t*.46)%1,.26)*(.35+.65*wave(angle*3)**6))
    elif key == 'gallimimus':
        direction=-1 if int(age/3)%2 and animated else 1
        add(base,color,.20+.97*wave(angle*7+direction*t*4.3+grain*.74)**11*wave(y*14+t*3)**2)
    elif key == 'parasaurolophus':
        add(base,color,.27+.75*ridge((y+t*.33)%1-.49,.25)*wave(angle*2-t*.72))
    elif key == 'dilophosaurus':
        add(base,color,.63*ridge(hypot(x*.6,y-.58),.36))
        flare=wave(t*.96)**4 if not animated else ridge(age-5,2.4)
        add(base,WARM,1.20*flare*ridge(y-.68,.30)*wave(angle*6)**3)
        add(base,RED,.76*flare*ridge(y-.82,.17)*wave(angle*4)**2)
        add(base,GREEN,.89*ridge(z-(age-7)*.74,.26)*ridge(y-.48,.26) if animated else 0)
    elif key == 'stegosaurus':
        add(base,color,.75*wave(y*34+angle*2-t)**7*ridge(x,.47))
        add(base,WARM,.77*ridge(y-.18,.27)*wave(angle-2*t)**8)
    elif key == 'ankylosaurus':
        add(base,color,.59*ridge(y-.21,.27)*wave(grain*2+angle-t*.52)**4)
        add(base,WARM,.72*ridge(z-(1.9*wave(t*1.23)-.93),.19)*ridge(y-.25,.32))
    elif key == 'rex':
        erupt=ridge(age-9.2,1.9) if animated else .07
        foot=ridge(hypot(radius*.52,y)-(age%2.6)*.44,.18)
        add(base,WARM,.77*foot+.89*eyes(pixel,.24,.67))
        add(base,WHITE,erupt*.8); add(base,RED,erupt*flow*.7)
    elif key == 'raptor':
        for offset in (0.,2.15,4.3):
            angle_of_raptor=t*.93+offset+y*.42
            add(base,color,.58*ridge(wrap(angle-angle_of_raptor),.57)); add(base,WARM,.64*eyes(pixel,angle_of_raptor,.58))
    elif key == 'spinosaurus':
        base=display('ocean',pixel,t)
        add(base,color,.94*ridge(wrap(angle-t*.89),.53)*ridge(y-.61,.5))
    elif key == 'carnotaurus':
        add(base,color,.96*ridge(y-(t*.91)%1,.30)+.55*eyes(pixel,-.24,.72))
        add(base,WARM,.34*flow*ridge(x,.56))
    elif key == 'compy':
        add(base,color,.89*wave(angle*8+grain*.30-t*3)**8*wave(y*29+grain-t*2)**6)
    elif key == 'pteranodon':
        add(base,color,1.04*ridge(y-.72-.11*cos(angle*2-t*1.2),.27)*wave(angle*2-t*2)**2)
        add(base,WHITE,.62*ridge((y+t*.76+grain*.12)%1-.51,.10)*wave(angle+t)**7)
    elif key == 'mosasaurus':
        base=display('ocean',pixel,t)
        up=ridge(y-(age-5.2)*.49,.30) if animated else ridge(y-.47-.41*wave(t),.19)
        add(base,WHITE,.68*up); add(base,color,.59*up*wave(grain+t))
    return base


def secret(key,pixel,t,age,reduced):
    x,y,z,angle,_,grain,_=pixel
    if key in ('life','dna'):
        twist=wave(angle*2-y*20+t*1.9)**14
        base=tint(WARM,twist*.84)
        add(base,CYAN,.6*wave(y*28+grain+t)**8 if key=='dna' else .39*wave(y*15+t)**4)
        return base
    if key == 'fossil': return display('amber',pixel,t)
    if key == 'festive': return display('christmas',pixel,t)
    if key == 'clever': return animal_light('raptor',pixel,t,age)
    if key in ('mirror','ruled'):
        base=animal_light('rex',pixel,t,age)
        add(base,WARM,.62*wave(grain*3+y*12+t*4)**12)
        return base
    if key == 'expense': return tint(WARM,.65+.33*wave(angle+y*8-t)**2)
    return tint(RED,.19+(.16 if reduced else .49)*wave(grain+angle*2+t*3)**6)


def crisis(state,pixel,t,now):
    _,y,_,angle,radius,grain,sector=pixel
    incident=state['incident']
    phase=incident['phase']
    age=now-incident['phaseAt']
    key=incident['key']
    reduced=state['settings']['reduced']
    if phase in ('normal','watch'): return jungle(pixel,t,.87)
    if phase == 'restored':
        base=jungle(pixel,t,.72)
        add(base,WARM,.91*ridge(y-age*.26,.38))
        return base
    if phase == 'storm': return tint(BLUE,(.19+.66*rain(pixel,t,True,key=='dock'))*(.73+.23*wave(t)))
    if phase == 'surge':
        return jungle(pixel,t,.14 if (int(age*1.5)+sector)%3==0 else .64)
    if phase == 'blackout': return [0.,0.,0.]
    if phase == 'backup': return display('emergency',pixel,t)
    if phase == 'approach': return tint(RED,.022+.058*wave(angle-t*.53))
    if phase == 'eyes':
        if key == 'dock':
            return tint(GREEN,.08*rain(pixel,t,True)+.70*eyes(pixel,-.6,.37))
        return tint(WARM,.84*eyes(pixel,state['animals']['rex']['angle'],.67))
    if phase == 'attack':
        impact=clip(1-age/(1.3 if reduced else 1.8))
        plane=ridge(hypot(radius*.66,y-.64)-age*.87,.42)
        base=tint(WARM,(.30 if reduced else .72)*impact+.66*plane)
        add(base,WHITE,plane*(.30 if reduced else .82)); add(base,RED,.63*wave(grain+y*14+t*3)**7*impact)
        return base
    if phase == 'frill': return animal_light('dilophosaurus',pixel,t,age+4)
    if phase in ('hunt','quiet') or phase == 'recover' and key in ('raptors','kitchen'):
        base=tint(WHITE if key=='kitchen' else GREEN,.052+.16*wave(y*21+angle*2-t*.3)**4)
        for identifier, creature in state['animals'].items():
            if not identifier.startswith('raptor') or identifier=='raptor' and key!='kitchen': continue
            bright=.94 if creature.get('reveal',0)>now else (.13 if key=='raptors' else .19)
            add(base,WARM,bright*eyes(pixel,creature['angle'],creature['height']))
        return base
    if phase == 'headlights':
        base=display('storm',pixel,t)
        add(base,WARM,.8*eyes(pixel,-.42,.25))
        return base
    if phase == 'corrupt': return tint(RED,.15+.44*wave(grain+t*1.7)**7)
    if phase == 'failed': return tint(WARM,.33*ridge(age%2.8-.16,.29)*eyes(pixel,.26,.42))
    base=display('emergency',pixel,t)
    if phase=='evacuate':
        add(base,WHITE,.66*ridge(wrap(angle-t*.78),.47)*ridge(y-.72,.48))
        add(base,GREEN,.42*ridge(wrap(angle+1.7),.47)*ridge(y-.45,.31))
        add(base,BLUE,.40*ridge(wrap(angle-1.8),.53)*ridge(y-.20,.30))
    if phase=='damage':
        base=tint(base,.34) if sector%2 else base
        add(base,WARM,.26*wave(grain+y*14+t*5)**13)
    if phase=='recover':
        add(base,GREEN,.14*len(incident['done'])*wave(y*10-angle+t))
    return base


def shift_light(mission, pixel, t, now, heading):
    _, y, _, angle, _, grain, _ = pixel
    signal = mission['signal']
    age = max(0, now - mission['since'])
    distance = wrap(angle - heading)
    weather = mission['weather']
    base = jungle(pixel, t, {'clear':.77,'dusk':.50,'storm':.33,'night':.19}[weather])
    if weather in ('storm','night'):
        add(base, BLUE, .27 * rain(pixel,t,weather == 'storm'))
    add(base, PALETTES[mission['zone']], .25 * ridge(distance,.84) * wave(y*6+t*.85+grain*.08))
    if signal == 'breach':
        power = .28 if mission['reduced'] else .75
        add(base, RED, (.26 + power * ridge(age - .25,.75)) * (.42 + .58 * ridge(distance,.91)))
        add(base, WARM, power * eyes(pixel, heading, .52) * ridge(age - .22,.84))
    elif signal == 'critical':
        add(base, RED, (.28 + .39 * wave(t*4.4)) * (.22 + .78 * ridge(distance,.96)))
    elif signal in ('call','offline'):
        add(base, WARM if signal == 'call' else CYAN, (.18 + .41 * wave(t*2.75)) * ridge(distance,.96))
    elif signal == 'responding':
        add(base, CYAN, .62 * ridge(distance,.93) * ridge(y-(age*.48)%1,.30))
    elif signal in ('clear','complete'):
        add(base, GREEN, .38 * wave(y*9-t*3) * (1 if signal == 'complete' else ridge(distance,.93)))
    return base


def night_light(state, pixel, t, now):
    x, y, _, angle, _, grain, _ = pixel
    phase = state['phase']
    age = max(0, now - state['since'])
    reduced = .45 if state['reduced'] else 1
    if phase == 'blackout':
        if state.get('presence'):
            # Echo the slow eye reflection on the west side of the strand.
            cycle = ((now - state['presence_at']) % 3.2) / 3.2
            glint = clip(min(cycle / .22, (.72 - cycle) / .28))
            intensity = .24 if state['reduced'] else .08 + .56 * glint
            return tint(WARM, intensity * eyes(pixel, -1.45, .52))
        pulse = strength = 0
        if state['overlay'] == 'footstep' and not state.get('accent'):
            pulse = ridge(now - state['effect_at'] - .11, .24)
            strength = state['intensity']
        return tint(WARM, pulse * strength * .18 * (1-y))
    if phase == 'attack':
        front = -1.45 if state['side'] == 'west' else 1.45 if state['side'] == 'east' else 0
        hue = PALETTES.get(state['species'], RED)
        spread = ridge(wrap(angle-front), .35 + 6*age)
        impact = reduced * ridge(age-.13,.52) * (.22 + .78*spread) * (.52 + .48*wave(y*7-age*16))
        base = tint(hue, impact)
        add(base, WHITE, impact * ridge(age-.10,.21) * .72)
        return base
    if phase == 'grid':
        dropout = 1.2 + wave(grain + angle*4)*1.55
        return jungle(pixel,t,.52*wave(t*18+grain)*clip((dropout-age)*2.7)) if age < dropout else [0.,0.,0.]
    if phase == 'rescue':
        base = tint(WHITE, .90*ridge(wrap(angle-age*1.55),.61)*(.50+.50*y)*clip((10-age)/2))
        add(base,WARM,.7*clip((age-4)/3-y*.85))
        return base
    if phase == 'sunrise':
        return tint(WARM, clip((age+.2)*.55-y*.86) * (.48+.25*wave(t+y*7)))
    if phase in ('menu','normal','holiday'):
        base = jungle(pixel,t,.52 if phase != 'holiday' else .33)
        add(base,BLUE,.10*rain(pixel,t))
        if phase == 'holiday':
            add(base,WARM,.35*wave(grain-t*.9)**12)
    elif phase == 'investigation':
        base = tint(RED,(.022+.019*wave(t*1.15+y))*(1-y))
    else:
        reserve = .28 + .72*state['power']/100
        base = tint(RED,(.20+.14*wave(t*1.1+grain))*reserve*clip(age/2+.1))
        add(base,BLUE,.035*rain(pixel,t))
        add(base, RED, state.get('danger', 0) * reduced * reserve * (.035 + .045 * wave(t * 2 + y)))
    if state['monitor']:
        relay_age = max(0, now - state.get('monitor_at', now))
        add(base,CYAN,(.21+.35*ridge(relay_age-.08,.39))*ridge(y-.56,.54))
    for side, direction in (('west',-1), ('east',1)):
        facing = ridge(x*direction-.69,.96)
        if state.get(side+'Closed'):
            add(base,RED,.23*facing*(.60+.40*ridge(y-.26,.46)))
        if state[side]:
            add(base,WHITE,.80*facing*(.85-.22*y))
    effect_age = now-state['effect_at']
    overlay, strength = state['overlay'], state['intensity']
    if overlay == 'footstep' and state.get('accent') == 'impact' and 0 <= effect_age < .65:
        direction = -1 if state['side'] == 'west' else 1
        travel = abs(x-direction*.8) + abs(y-.4)
        add(base, WARM, reduced*strength*ridge(travel-effect_age*3.8,.29)*clip(1-effect_age*1.7))
    elif overlay == 'footstep' and state.get('accent') == 'reveal' and 0 <= effect_age < .29:
        direction = -1 if state['side'] == 'west' else 1
        add(base, WARM, reduced*strength*ridge(x*direction-.7,.7)*ridge(effect_age-.06,.23))
    elif overlay == 'footstep' and not state.get('accent') and 0 <= effect_age < 1.4:
        add(base,WARM,strength*.67*ridge(y-effect_age*.88,.25))
    elif overlay == 'charge':
        charge_time = effect_age * 5.05 / state.get('charge_duration', 5.05)
        if CHARGE_ONSETS[0] <= charge_time < 5.05:
            onset = CHARGE_ONSETS[bisect_right(CHARGE_ONSETS,charge_time)-1]
            step = charge_time-onset
            direction = -1 if state['side'] == 'west' else 1
            if step < .34:
                add(base,WARM,strength*.46*ridge(y-step*3,.32)*ridge(x*direction-.68,.79)*clip(charge_time/3.1))
    elif overlay == 'shutter' and phase != 'investigation' and effect_age < .9:
        direction = -1 if state['side'] == 'west' else 1
        height = 1-effect_age*1.4 if strength >= .7 else effect_age*1.4
        add(base,RED,.73*ridge(y-height,.31)*ridge(x*direction-.68,.83))
    elif overlay == 'thunder' and phase != 'investigation' and effect_age < .65:
        add(base,WHITE,reduced*strength*ridge(effect_age-.12,.40)*(.52+.48*y))
    elif overlay == 'observation' and effect_age < 10:
        base = animal_light(state['species'],pixel,t,effect_age,animated=True)
    return base


def effect_for(state,pixel,t,now):
    x,y,z,angle,_,grain,sector=pixel
    scene=state['scene']
    tour=state['tour']
    weather=state['weather']
    if night := state.get('night'):
        brightness = night.get('brightness', 1)
        return [channel * brightness for channel in night_light(night, pixel, t, now)]
    if mission := state.get('mission'):
        return shift_light(mission, pixel, t, now, state['_mission_heading'])
    if state['incident']:
        base=crisis(state,pixel,t,now)
    elif state['ambient']:
        base=display(state['ambient'],pixel,t)
    elif not state['main']:
        base=display('emergency',pixel,t) if state['generator']=='online' else [0.,0.,0.]
    elif scene:
        age=now-scene['start']
        key=scene['key']
        if scene['kind']=='secret': base=secret(key,pixel,t,age,state['settings']['reduced'])
        elif scene['kind']=='ambient': base=display(key,pixel,t)
        else: base=animal_light(key,pixel,t,age,scene['kind']=='encounter')
    elif tour and not tour['finished']:
        stop=tour['stop']
        key=('nublar','brachiosaurus','gallimimus','triceratops','dilophosaurus','rex','sunset')[max(0,min(6,stop))]
        base=display(key,pixel,t) if key in ('nublar','sunset') else animal_light(key,pixel,t,now-tour['at'],stop!=5)
        add(base,WARM,.38*eyes(pixel,t*.36,.22))
    elif weather=='clear':
        base=jungle(pixel,t)
    elif weather=='overcast':
        base=jungle(pixel,t,.62); add(base,BLUE,.16*y)
    elif weather=='night':
        base=jungle(pixel,t,.24); add(base,BLUE,.16*wave(y*4+angle-t*.37))
    else:
        base=jungle(pixel,t,.35); add(base,BLUE,.77*rain(pixel,t,weather!='rain',weather=='cyclone'))
    if not state['ambient'] and not state['incident']:
        if not state['available'][SECTORS[sector]] and state['main']:
            for index in range(3): base[index] *= .14
        for key,heading,lit,unarmed,escaped in state['_enclosures']:
            region=ridge(wrap(angle-heading),.53)
            if unarmed:
                for index in range(3): base[index] *= 1-.85*region
            if lit: add(base,WHITE,.58*region)
            if escaped: add(base,PALETTES[key],.72*eyes(pixel,heading,.52))
    beam=state['beam']
    if beam['on'] and not state['ambient']:
        add(base,WHITE,.79*cone(pixel,beam))
        for creature in state['_visible']:
            add(base,WARM,.60*eyes(pixel,creature['angle'],creature['height']))
    return base


def active_light(event,pixel,age,reduced):
    x,y,z,angle,radius,grain,sector=pixel
    kind=event['light']
    power=event['_power']
    target=event['pan']*1.65
    if kind=='footstep':
        distance=hypot((x-event['pan']*.45)*.56,y-.04,z*.41)
        return WARM,ridge(distance-age*.85,.22)*power
    if kind=='lightning':
        return WHITE,(.24 if reduced else .56)*ridge(wrap(angle-target),.84)*ridge(age-.16,.42)
    if kind in ('restore','reroute','generator','fence'):
        return (WARM if kind=='restore' else CYAN),.9*ridge(y-age*.72+.04,.25)*(1 if kind!='reroute' else wave(angle-age*1.1))
    if kind in ('scan','diagnostic','locate','flood'):
        return WHITE,.89*ridge(wrap(angle-target-(age-.38)*1.8),.39)
    if kind in ('gate','cameras'):
        return RED,.65*ridge(wrap(angle-target),.47)*ridge(y-.45,.53)
    if kind in ('surge','sensor'):
        return BLUE,.36*ridge(wrap(angle-target),.43)*wave(tau*y+age)
    if kind=='failed':
        return WARM,.77*eyes(pixel,target,.42+min(.28,power*.18))*ridge(age-.20,.28)
    if kind=='vehicle':
        return WARM,.81*eyes(pixel,target+age*1.78,.24)
    if kind=='ambient-encounter':
        return WARM,(.38 if reduced else .71)*eyes(pixel,target,.57)*ridge(age-.39,.88)
    if kind in ('brachiosaurus','gallimimus','feeding','distant','eyes','rain'):
        return PALETTES.get(kind,BLUE if kind=='rain' else GREEN),.61*ridge(y-age*.7,.22)*(.38+.62*wave(angle*5+grain))
    return WARM,0


def renderer(points,path):
    mapped=tuple(map_points(points))
    state=None
    timestamp=None

    def frame(_elapsed):
        nonlocal timestamp,state
        try:
            changed=path.stat().st_mtime_ns
            if changed!=timestamp:
                current=json.loads(path.read_text(encoding='utf-8'))
                current['_enclosures']=[(key,current['animals'][key]['angle'],zone['lights'],not zone['fence'],zone['escaped'])
                                         for key,zone in current['paddocks'].items() if zone['lights'] or not zone['fence'] or zone['escaped']]
                current['_visible']=[creature for creature in current['animals'].values() if creature.get('reveal',0)>current['now']]
                if mission := current.get('mission'):
                    current['_mission_heading']=current['animals'][mission['zone']]['angle']
                state=current
                timestamp=changed
        except (OSError,ValueError,KeyError):
            pass
        if not state:
            return bytes(3*len(mapped))
        now=monotonic()
        t=(now-state['started'])%10000
        events=[]
        dark = state['incident'] and state['incident']['phase']=='blackout' or not state['incident'] and not state['ambient'] and not state['main'] and state['generator']!='online'
        for event in ([] if dark else state['events']):
            age=now-event['start']
            if event['light'] and (0<=age<2.1) and (not state['ambient'] or event['light']=='ambient-encounter'):
                detail=event['detail']
                event['_power']=min(1.0,.22+.14*int(detail)) if detail.isdigit() else .55
                events.append((event,age,clip(1-age/2.1)))
        output=bytearray()
        reduced=state['settings']['reduced']
        for pixel in mapped:
            light=effect_for(state,pixel,t,now)
            for event,age,fade in events:
                color,power=active_light(event,pixel,age,reduced)
                add(light,color,power*fade)
            # Keep the full mapped frame under the controller's existing brightness cap.
            output.extend(int(min(255,channel)*.28) for channel in light)
        return bytes(output)

    return frame


def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('state',type=Path)
    parser.add_argument('--positions',type=Path)
    args=parser.parse_args()
    play(render=renderer(read_positions(args.positions),args.state))


if __name__=='__main__':
    main()
