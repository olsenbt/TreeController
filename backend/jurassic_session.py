"""Isla Nublar's shared simulation clock and park controls."""

from copy import deepcopy
import json
from math import cos, isfinite, pi, sin, tau
from pathlib import Path
from random import Random
from re import fullmatch
from secrets import token_urlsafe
from time import monotonic, time

ROOT = Path(__file__).resolve().parent
CATALOG = ROOT / 'jurassic_data.json'
if not CATALOG.is_file():
    CATALOG = ROOT.parent / 'assets' / 'jurassic' / 'park.json'


def catalog():
    return json.loads(CATALOG.read_text(encoding='utf-8'))


def wrap(angle):
    return (angle + pi) % tau - pi


def number(value, low, high):
    if type(value) not in (int, float) or not isfinite(value) or not low <= value <= high:
        raise ValueError('Control value out of range.')
    return value


LEVELS = ('tourist', 'manager', 'admin', 'specialist', 'chaos')
SETTINGS = {'difficulty':'manager', 'frequency':.45, 'aggression':.42, 'weather':.6,
            'ambience':.62, 'roar':.65, 'music':.46, 'surprise':False, 'ambientSurprise':False, 'reduced':True, 'duration':'standard'}
SOUNDS = {'normal':'arrival','storm':'thunder','surge':'relay','blackout':'shutdown','backup':'alarm',
          'approach':'radio','eyes':'breath','attack':'rex','damage':'metal','recover':'radio',
          'watch':'radio','hunt':'raptor','headlights':'generator','frill':'dilophosaurus','corrupt':'static',
          'failed':'failed','quiet':'click','evacuate':'helicopter','restored':'restored'}
CRISIS_WEATHER = {'rex':'thunder','blackout':'thunder','raptors':'night','dock':'cyclone','sabotage':'overcast',
                  'generator':'night','kitchen':'night','evac':'cyclone'}


class StationBusy(Exception):
    pass


class Park:
    def __init__(self, path, now=None, rng=None):
        now = monotonic() if now is None else now
        self.path = path
        self.data = catalog()
        self.rng = rng or Random()
        self.species = {row[0]: row for row in self.data['species']}
        self.facilities = {row[0]: row for row in self.data['facilities']}
        self.state = {
            'session':token_urlsafe(12), 'weather':'clear', 'main':True, 'generator':'standby',
            'priority':'fences', 'circuits':{key: True for key, *_ in self.data['systems']},
            'paddocks':{key:{'fence':True,'integrity':100,'lights':False,'feeding':0,'escaped':False} for key in self.species},
            'animals':{}, 'scene':None, 'ambient':None, 'incident':None, 'tour':None,
            'beam':{'on':False,'angle':0.,'width':.38}, 'settings':SETTINGS.copy(),
            'events':[], 'logs':[], 'found':[], 'breakers':[], 'restricted':0,
        }
        self.settings = self.state['settings']
        self.started = now
        self.next_routine = now + 16
        self.next_weather = now + 37
        self.next_emergency = now + 135
        self.next_ambient = now + 49
        self.last_step = now
        self.counter = 0
        self.owner = None
        self.expires = 0
        self.room = None
        self.resume = None
        self.failure_until = {}
        self.log('Island uplink established. Operator clearance 5.')
        self.log('Animal census complete. Perimeter armed.')
        self.move(now, 0)

    @property
    def keep_running(self):
        return bool(self.owner or self.state['ambient'])

    def join(self, token, now):
        if not isinstance(token, str) or not fullmatch(r'[a-f0-9]{32}',token):
            raise ValueError('Invalid operator session.')
        if self.owner and self.owner != token and self.expires > now:
            raise StationBusy('Another operator is controlling the park.')
        self.owner, self.expires = token, now + 25

    def authorized(self, token, now):
        if not self.owner or self.owner != token or self.expires < now:
            raise StationBusy('Operator link expired. Connect again.')
        self.expires = now + 25

    def log(self, message, level='info'):
        self.counter += 1
        logs = self.state['logs']
        logs.append({'id':self.counter,'message':message,'level':level,'time':int(time())})
        del logs[:-65]

    def emit(self, kind, now, detail='', pan=0, light=None):
        self.counter += 1
        self.state['events'].append(dict(id=self.counter, kind=kind, start=now, detail=detail, pan=pan, light=light))

    def available(self, key):
        state = self.state
        if not state['circuits'][key]:
            return False
        if state['main']:
            return True
        return state['generator'] == 'online' and key in {state['priority'],'cameras','comms','sensors'}

    def weather(self, weather, now, automatic=False):
        self.state['weather'] = weather
        if not automatic:
            self.next_weather = now + 54
        label = dict(self.data['weather'])[weather]
        self.log('Weather advisory · ' + label, 'warn' if weather in ('thunder','cyclone') else 'info')
        if weather in ('thunder','cyclone'):
            self.emit('thunder', now, label, -.43, 'lightning')

    def move(self, now, delta):
        state = self.state
        active = state['animals']
        incident = state['incident']
        phase = incident and incident['phase']
        elapsed = now - self.started
        for index, (key, row) in enumerate(self.species.items()):
            target = state['paddocks'][key]
            existing = active.get(key, {})
            escaping = target['escaped']
            fed = now < target['feeding']
            speed = .095 + (index % 4) * .025
            angle = wrap(existing.get('angle', index * .79) + delta * speed * (2.8 + self.settings['aggression'] if escaping else 1))
            behavior = 'Grazing' if fed else ('Hunting' if escaping else row[7])
            if key == 'rex' and phase in ('approach','eyes','attack'):
                behavior = {'approach':'Hunting','eyes':'Alert','attack':'Attacking'}[phase]
                angle = sin(elapsed * .19) * (.6 if phase == 'approach' else .15)
            active[key] = {'angle':angle,'x':row[13] + 3.1 * sin(angle),'y':row[14] + 2.1 * cos(angle),
                           'height':.63 if key == 'rex' else .38 + .19 * sin(index), 'behavior':behavior,
                           'speed':speed,'awareness':.74 if escaping else .38 if fed else .52,'aggression':self.settings['aggression']}
            if escaping and state['beam']['on'] and abs(wrap(angle-state['beam']['angle'])) < state['beam']['width']*.72:
                active[key].update(reveal=now+1.1,behavior='Alert')
        if incident and incident['key'] == 'raptors':
            for index in range(3):
                key = f'raptor{index+1}'
                old = active.get(key, {})
                retreat = old.get('retreat',0)
                angle = wrap(old.get('angle',(-1.5,.65,2.2)[index]) + delta * (.13 + index * .04) * (-1 if index == 1 else 1) * (4 if retreat > now else 1))
                active[key] = {'angle':angle,'height':.36 + index * .13,'behavior':'Retreating' if retreat > now else 'Hunting','retreat':retreat}
                beam = state['beam']
                if phase in ('hunt','recover') and beam['on'] and abs(wrap(angle-beam['angle'])) < beam['width'] * .80 and key not in state['found'] and retreat <= now:
                    state['found'].append(key)
                    active[key]['reveal'] = now + 2.3
                    active[key]['retreat'] = now + 4
                    self.log('Visual contact · Raptor ' + str(index+1), 'warn')
                    self.emit('raptor',now,'Raptor located',sin(angle),'eyes')
                elif old.get('reveal',0) > now:
                    active[key]['reveal'] = old['reveal']

    def start_incident(self, key, now):
        if self.state['incident']:
            raise ValueError('An incident is already active. Resolve it or press Emergency stop.')
        definition = self.data['incidents'].get(key)
        if not definition:
            raise ValueError('Unknown incident.')
        _, title, _, steps, _ = definition
        scale = {'short':.50,'standard':1,'extended':1.35}[self.settings['duration']]
        timeline = [(0, steps[0][1])]
        for offset, phase in steps[1:]:
            jitter = self.rng.uniform(-1.9,2.6) if phase in ('approach','eyes','attack','frill','hunt') else 0
            timeline.append((max(timeline[-1][0]+1,(offset+jitter)*scale),phase))
        self.state.update(incident={'key':key,'start':now,'phase':None,'index':-1,'phaseAt':now,'done':[],
                                   'timeline':timeline,'nextFoot':0,'foot':0,'attempts':0,'breakerIndex':0},
                          tour=None, scene=None, ambient=None, found=[], breakers=[])
        self.next_emergency = now + 130
        self.log('Incident opened · ' + title,'alert')
        self.tick_incident(now)

    def set_phase(self, incident, phase, now):
        incident.update(phase=phase,phaseAt=now)
        key = incident['key']
        state = self.state
        if phase == 'storm':
            self.weather(CRISIS_WEATHER[key],now,True)
        elif phase == 'surge':
            for circuit in ('sensors','lighting') if key != 'sabotage' else ('cameras','lighting','comms','sensors'):
                self.failure_until[circuit] = now + 4.7
            self.log('Voltage fluctuation across the perimeter','warn')
        elif phase == 'blackout':
            state.update(main=False,generator='offline')
            if key in ('rex','blackout'):
                state['paddocks']['rex'].update(fence=False,integrity=42,escaped=True)
                state['circuits']['fences'] = False
            self.log('Primary power unavailable','alert')
        elif phase == 'backup':
            state['generator'] = 'online' if key != 'blackout' else 'offline'
            self.log('Paddock 08 containment unknown','alert')
        elif phase in ('approach','hunt'):
            incident['nextFoot'] = now + 1
            if key == 'raptors':
                state['paddocks']['raptor'].update(escaped=True,fence=False)
            self.log('Movement detected beyond the perimeter','warn')
        elif phase in ('eyes','quiet'):
            state['circuits']['lighting'] = False
            self.log('Motion detected · hold position','warn')
        elif phase in ('attack','frill'):
            self.log('Animal contact confirmed','alert')
        elif phase == 'damage':
            state.update(main=False,generator='offline')
            state['circuits'].update(fences=False,lighting=False,cameras=False)
            self.log('Containment circuits are offline','alert')
        elif phase == 'headlights':
            state['circuits']['comms'] = False
            self.log('East Dock communications lost','alert')
        elif phase == 'corrupt':
            state['circuits']['cameras'] = False
            self.log('Unauthorized process intercepted. Camera stream integrity lost.','alert')
        elif phase == 'recover':
            if key == 'generator':
                state['breakers'] = self.rng.sample(['A','B','C'],3)
            self.log('Recovery controls released to operator','warn')
        cue = SOUNDS.get(phase)
        if cue:
            detail = (dict(storm='Storm warning. Proceed with caution.', blackout='Primary power is down. Switching to auxiliary.',
                           surge='Control, check the fence readouts.', damage='Perimeter fence is down.',
                           recover='Control, follow the recovery checklist.', watch='Security monitoring the perimeter.')
                      .get(phase, phase))
            self.emit(cue,now,detail,.26 if phase in ('eyes','frill') else 0)

    def tick_incident(self, now):
        incident = self.state['incident']
        if not incident:
            return
        if incident['phase'] == 'restored':
            if now - incident['phaseAt'] >= 12:
                self.state['incident'] = None
            return
        age = now - incident['start']
        while incident['index'] + 1 < len(incident['timeline']):
            index = incident['index'] + 1
            offset, phase = incident['timeline'][index]
            if age < offset:
                break
            incident['index'] = index
            self.set_phase(incident,phase,now)
        if incident['phase'] in ('approach','hunt') and now >= incident['nextFoot']:
            incident['foot'] += 1
            incident['nextFoot'] = now + self.rng.uniform(2.2,4.6)
            pan = sin(self.state['animals']['rex']['angle']) if incident['phase'] == 'approach' else self.rng.uniform(-.85,.85)
            self.emit('footstep' if incident['phase'] == 'approach' else 'click',now,str(incident['foot']),pan,'footstep')

    def objective(self, key, now):
        state = self.state
        incident = state['incident']
        if not incident or key not in self.data['incidents'][incident['key']][4]:
            raise ValueError('This control is not part of the active recovery checklist.')
        if incident['phase'] not in ('recover','hunt','evacuate'):
            raise ValueError('Wait for the recovery controls to come online.')
        done = incident['done']
        if key in done:
            return
        requirements = {'rexgate':'fences','reboot':'terminate','route':'helipad'}
        dependency = requirements.get(key)
        if dependency and dependency not in done:
            raise ValueError(self.data['objectives'][dependency] + ' first.')
        if key in ('fences','cameras') and 'generator' in self.data['incidents'][incident['key']][4] and 'generator' not in done:
            raise ValueError('Start emergency power first.')
        if key == 'generator' and incident['key'] == 'generator' and 'breakers' not in done:
            incident['attempts'] += 1
            self.emit('failed',now,str(incident['attempts']),0,'failed')
            self.log('Generator start failed. Reset auxiliary breakers in order.','alert')
            return
        if key == 'breakers':
            raise ValueError('Reset the three labeled breakers in order.')
        if key.startswith('raptor') and key not in state['found']:
            raise ValueError('Locate that raptor with the flashlight first.')
        if key.startswith('kitchen') and (state['beam']['on'] or self.kitchen_alert(now)):
            self.emit('click',now,'Raptor alerted',.54)
            raise ValueError('A raptor is watching. Switch off the light and wait for a quiet interval.')
        if key == 'generator':
            state['generator'] = 'online'
        if key in state['circuits']:
            state['circuits'][key] = True
        if key in ('rexgate','dockgate'):
            state['paddocks']['rex' if key == 'rexgate' else 'dilophosaurus'].update(fence=True,escaped=False,integrity=100)
        done.append(key)
        cue = {'generator':'generator','fences':'fence','cameras':'scan','comms':'radio','helipad':'reroute'}.get(key,'gate')
        self.emit(cue,now,self.data['objectives'][key],0,cue)
        self.log('Recovery confirmed · '+self.data['objectives'][key])
        self.finish_if_ready(now)

    def finish_if_ready(self, now):
        state = self.state
        incident = state['incident']
        if not set(self.data['incidents'][incident['key']][4]).issubset(incident['done']):
            return
        state.update(main=True,generator='standby',weather='clear')
        state['circuits'].update({key:True for key in state['circuits']})
        for enclosure in state['paddocks'].values():
            enclosure.update(fence=True,escaped=False,integrity=100)
        self.set_phase(incident,'restored',now)
        self.emit('brachiosaurus',now,'Park restored',-.25,'restore')
        self.log('All animals contained. Primary power restored.')
        self.next_emergency = now + 145
        self.next_weather = now + 54

    def kitchen_alert(self, now):
        incident = self.state['incident']
        return bool(incident and incident['key'] == 'kitchen' and (now-incident['start']) % 9 < 3.1)

    def tick_tour(self, now):
        tour = self.state['tour']
        if not tour or tour['finished'] or now < tour['next']:
            return
        stops = self.data['tour']
        if tour['stop'] + 1 >= len(stops):
            tour['finished'] = True
            self.state['scene'] = {'kind':'ambient','key':'sunset','start':now,'until':now+27}
            self.log('Explorer docked at Visitor Center.')
            self.emit('restored',now,'Tour complete',0)
            return
        tour['stop'] += 1
        tour.update(next=now+12, at=now)
        key, label, line = stops[tour['stop']]
        self.log('Explorer 04 · ' + label)
        if tour['stop'] == 5 and tour['mode'] == 'live' and tour['interrupt']:
            self.start_incident('rex',now)
            self.log('Explorer 04 stalled outside Paddock 08.','alert')
            return
        cue = key if key in self.species and key != 'rex' else 'arrival' if tour['stop']==0 else 'gate' if tour['stop']==5 else 'restored'
        self.emit(cue,now,line,.25)

    def routine(self, now):
        pool = ['feeding','brachiosaurus','gallimimus','vehicle','distant']
        if self.state['weather'] in ('rain','thunder','cyclone'):
            pool.extend(['rain','thunder','surge','sensor'])
        event = self.rng.choice(pool)
        if event == 'feeding':
            key = self.rng.choice(['triceratops','brachiosaurus','stegosaurus'])
            self.state['paddocks'][key]['feeding'] = now + 12
            self.log('Routine feeding · '+self.species[key][1])
        elif event in ('surge','sensor'):
            circuit = 'lighting' if event == 'surge' else 'sensors'
            self.failure_until[circuit] = now + 3
            self.log('Temporary ' + ('voltage fluctuation' if event == 'surge' else 'motion sensor dropout'),'warn')
        cue = {'feeding':'jungle','surge':'relay','sensor':'static','distant':'distant'}.get(event,event)
        self.emit(cue,now,event,self.rng.uniform(-.66,.66),event)

    def tick(self, now):
        state = self.state
        self.failure_until = {key:end for key,end in self.failure_until.items() if end > now}
        if state.get('mission') or state.get('night'):
            self.last_step = now
            return
        if state['scene'] and state['scene'].get('until',now+1) <= now:
            state['scene'] = None
        state['events'][:] = [event for event in state['events'][-45:] if now-event['start'] < 18]
        self.tick_incident(now)
        self.tick_tour(now)
        self.move(now,min(1.5,max(0,now-self.last_step)))
        self.last_step = now
        if state['ambient'] and now>=self.next_ambient:
            self.next_ambient=now+self.rng.uniform(38,90)
            if self.settings['ambientSurprise'] and self.settings['difficulty']!='tourist':
                key=self.rng.choice(('rex','raptor','distant'))
                self.emit(key,now,'Optional ambient encounter',self.rng.uniform(-.7,.7),'ambient-encounter')
        if state['incident'] or state['tour'] or state['ambient']:
            return
        level = LEVELS.index(self.settings['difficulty'])
        if now >= self.next_weather:
            step = ['clear','overcast','rain','thunder','cyclone']
            index = step.index(state['weather']) if state['weather'] in step else 0
            change = 1 if self.rng.random() < self.settings['weather'] or index == 0 else -1
            self.weather(step[min(4,max(0,index+change))],now,True)
            self.next_weather = now + self.rng.uniform(26,56)
        if now >= self.next_routine:
            self.routine(now)
            self.next_routine = now + self.rng.uniform(11,28)
        if not level or now < self.next_emergency:
            return
        self.next_emergency = now + self.rng.uniform(33,80) * (1.45-self.settings['frequency'])
        climate = .23 if state['weather'] in ('thunder','cyclone') else 0
        compromised = [key for key, p in state['paddocks'].items() if not p['fence']]
        if self.rng.random() > min(.88,.07*level + climate + .23*self.settings['frequency'] + .08*bool(compromised)):
            return
        if level >= 2 and self.settings['surprise']:
            choices = ('rex','raptors','dock','sabotage','generator','kitchen','evac')[:min(7,level+3)]
            preferred = {'rex':'rex','raptor':'raptors','dilophosaurus':'dock'}
            key = next((preferred[candidate] for candidate in compromised if candidate in preferred),None)
            self.start_incident(key or self.rng.choice(choices),now)
        else:
            part = self.rng.choice(list(state['circuits']))
            self.failure_until[part] = now + 6
            self.log('Circuit overload · '+part,'warn')
            self.emit('relay',now,part,0,'surge')
            if compromised and self.rng.random() < .30 + .36*self.settings['aggression']:
                animal = self.rng.choice(compromised)
                state['paddocks'][animal]['escaped'] = True
                self.log('Animal outside perimeter · '+self.species[animal][1],'alert')
                self.emit('distant',now,animal,0,'eyes')

    def set_controls(self, values):
        if not isinstance(values,dict):
            raise ValueError('Invalid park settings.')
        updated = self.settings.copy()
        for key, value in values.items():
            if key in ('frequency','aggression','weather','ambience','roar','music'):
                updated[key] = number(value,0,1)
            elif key in ('surprise','ambientSurprise','reduced') and type(value) is bool:
                updated[key] = value
            elif key == 'difficulty' and value in LEVELS:
                updated[key] = value
            elif key == 'duration' and value in ('short','standard','extended'):
                updated[key] = value
            else:
                raise ValueError('Invalid setting.')
        self.settings.update(updated)

    def recover_calm(self, now):
        state = self.state
        state.update(incident=None,tour=None,scene=None,ambient='nublar',main=True,generator='standby',weather='clear',found=[],breakers=[])
        state['beam']['on'] = False
        self.settings['ambientSurprise'] = False
        state['events'].clear()
        self.failure_until.clear()
        for paddock in state['paddocks'].values():
            paddock.update(fence=True,integrity=100,escaped=False,lights=False)
        state['circuits'].update({key:True for key in state['circuits']})
        self.log('Emergency stop · park returned to calm display.')
        self.next_emergency = now + 145

    def command(self, command, data, now):
        state = self.state
        key = data.get('key')
        if key is not None and (not isinstance(key,str) or len(key)>40):
            raise ValueError('Invalid park selection.')
        if command == 'sync':
            return
        if command == 'night':
            self.night_signal(data, now)
            return
        state.pop('night', None)
        if command == 'shift':
            self.shift_signal(key, data, now)
            return
        state.pop('mission', None)
        if command == 'settings':
            self.set_controls(data.get('values'))
        elif command == 'stop':
            self.recover_calm(now)
        elif command == 'incident':
            self.start_incident(key,now)
        elif command == 'objective':
            self.objective(key,now)
        elif command == 'breaker':
            incident = state['incident']
            if not incident or incident['key'] != 'generator' or incident['phase'] != 'recover':
                raise ValueError('Auxiliary breaker controls are unavailable.')
            index = incident['breakerIndex']
            if index >= len(state['breakers']):
                return
            if key == state['breakers'][index]:
                incident['breakerIndex'] += 1
                self.emit('relay',now,key,0,'reroute')
                if incident['breakerIndex'] == 3:
                    incident['done'].append('breakers')
                    self.log('Auxiliary circuit breakers reset.')
            else:
                incident['breakerIndex'] = 0
                self.emit('failed',now,key,0,'failed')
                self.log('Breaker sequence rejected. Begin at the first position.','alert')
        elif command == 'weather' and key in dict(self.data['weather']):
            self.weather(key,now)
        elif command in ('feed','flood','diagnostic','fence','locate','secure') and key in self.species:
            enclosure = state['paddocks'][key]
            if command == 'fence' and data.get('confirmed') is not True:
                raise ValueError('Confirm the fence operation.')
            label = self.species[key][1]
            if command == 'feed':
                enclosure['feeding'] = now + 14
            elif command == 'flood':
                enclosure['lights'] = not enclosure['lights']
            elif command == 'fence':
                enclosure['fence'] = not enclosure['fence']
                enclosure['integrity'] = 100 if enclosure['fence'] else 28
                if not enclosure['fence']:
                    self.next_emergency = min(self.next_emergency,now + 13)
            elif command == 'secure':
                if state['incident']:
                    raise ValueError('Secure animals through the active incident checklist.')
                if not enclosure['fence'] or not self.available('fences'):
                    raise ValueError('Re-arm the paddock and restore the fence circuit first.')
                enclosure.update(escaped=False,integrity=100)
            self.log(f'{label} · {command}' + (' offline' if command == 'fence' and not enclosure['fence'] else ''),'warn' if command == 'fence' and not enclosure['fence'] else 'info')
            self.emit({'feed':'jungle','flood':'relay','locate':'scan','diagnostic':'scan','fence':'fence','secure':'gate'}[command],now,key,sin(state['animals'][key]['angle']),command)
        elif command == 'circuit' and key in state['circuits']:
            state['circuits'][key] = not state['circuits'][key]
            self.log('Circuit '+key+' '+('enabled' if state['circuits'][key] else 'isolated'))
            self.emit('relay',now,key,0,'surge')
        elif command == 'priority' and key in state['circuits']:
            state['priority'] = key
            self.emit('relay',now,key,0,'reroute')
            self.log('Auxiliary power rerouted to '+key)
        elif command == 'power':
            state['main'] = not state['main']
            self.emit('restored' if state['main'] else 'shutdown',now,'Primary power',0,'restore' if state['main'] else None)
            self.log('Primary power '+('restored' if state['main'] else 'isolated'),'warn')
        elif command == 'generator':
            if state['incident'] and 'generator' in self.data['incidents'][state['incident']['key']][4]:
                self.objective('generator',now)
            else:
                state['generator'] = 'standby' if state['generator'] == 'online' else 'online'
                self.emit('generator',now,state['generator'],0,'generator')
                self.log('Emergency generator · '+state['generator'])
        elif command == 'reset' and key in state['circuits']:
            state['circuits'][key] = True
            self.failure_until.pop(key,None)
            self.emit('relay',now,key,0,'reroute')
            self.log('Breaker reset · '+key)
        elif command == 'reboot':
            if state['incident'] and state['incident']['key'] == 'sabotage':
                self.objective('reboot',now)
            else:
                self.failure_until.clear()
                state['circuits'].update({name:True for name in state['circuits']})
                self.emit('restored',now,'Diagnostics complete',0,'restore')
                self.log('System reboot complete. All circuits rechecked.')
        elif command == 'beam':
            on = data.get('on')
            if type(on) is not bool:
                raise ValueError('Invalid flashlight switch.')
            state['beam'] = {'on':on,'angle':number(data.get('angle'),-3.142,3.142),'width':number(data.get('width'),.12,1.25)}
        elif command in ('encounter','specimen') and key in self.species:
            if state['incident']:
                raise ValueError('Complete the active incident to stage an encounter.')
            state.update(ambient=None,tour=None,scene={'kind':command,'key':key,'start':now,'until':now+14} if command=='encounter' else {'kind':command,'key':key,'start':now})
            self.emit(key,now,self.species[key][1],sin(state['animals'][key]['angle']))
            self.log('Specimen observation · '+self.species[key][1])
        elif command == 'facility' and key in self.facilities:
            if state['incident']:
                raise ValueError('Facility ambience is unavailable during a crisis.')
            facility = self.facilities[key]
            state.update(ambient=None,tour=None,scene={'kind':'ambient','key':facility[5],'start':now,'until':now+25})
            self.emit(facility[6],now,facility[1],0,'scan')
        elif command == 'ambient' and key in {row[0] for row in self.data['ambient']}:
            if state['incident']:
                raise ValueError('Complete the incident or press Emergency stop first.')
            state.update(ambient=key,scene=None,tour=None)
            self.next_ambient=now+self.rng.uniform(35,62)
            self.log('Ambient program · '+key)
        elif command == 'operations':
            state.update(ambient=None,scene=None,tour=None)
        elif command == 'tour' and key in ('scenic','live'):
            if state['incident']:
                raise ValueError('Tour dispatch is suspended during a crisis.')
            state.update(ambient=None,scene=None,tour={'mode':key,'stop':-1,'next':now,'at':now,'finished':False,
                                                       'interrupt':key=='live' and self.rng.random()<.63})
            self.tick_tour(now)
        elif command == 'tour_next' and state['tour']:
            state['tour']['next'] = now
            self.tick_tour(now)
        elif command == 'restricted':
            state['restricted'] += 1
            self.log('Access denied · restricted InGen material','warn')
            if state['restricted'] >= 3:
                self.secret('denied',now)
        elif command == 'secret' and key in {row[0] for row in self.data['secrets']}:
            self.secret(key,now)
        elif command == 'share':
            self.room = token_urlsafe(18) if data.get('on') is True else None
        else:
            raise ValueError('Unknown park control.')

    def night_signal(self, data, now):
        phase = data.get('key')
        overlay = data.get('overlay', '')
        side = data.get('side', '')
        species = data.get('species', '')
        serial = data.get('serial', 0)
        if (phase not in ('menu', 'normal', 'grid', 'survival', 'investigation', 'blackout', 'attack', 'rescue', 'sunrise', 'holiday')
                or overlay not in ('', 'thunder', 'shutter', 'footstep', 'charge', 'observation')
                or side not in ('', 'west', 'east')
                or species not in ('', *self.species)
                or type(serial) is not int or serial < 0
                or any(type(data.get(key)) is not bool for key in ('monitor', 'west', 'east', 'reduced'))):
            raise ValueError('Invalid night shift signal.')
        intensity = number(data.get('intensity'), 0, 1)
        power = number(data.get('power'), 0, 100)
        brightness = number(data.get('brightness', 1), 0, 1)
        danger = number(data.get('danger', 0), 0, 1)
        presence = data.get('presence', False)
        if type(presence) is not bool:
            raise ValueError('Invalid blackout presence.')
        charge_duration = number(data.get('chargeDuration', 5.05), 1, 10)
        accent = data.get('accent', '')
        if accent not in ('', 'reveal', 'impact'):
            raise ValueError('Invalid night shift accent.')
        phase_age = number(data.get('phaseAge', 0), 0, 1500)
        effect_age = number(data.get('effectAge', 0), 0, 1500)
        previous = self.state.get('night', {})
        sides = {key: data.get(key, False) for key in ('westClosed', 'eastClosed')}
        if any(type(value) is not bool for value in sides.values()):
            raise ValueError('Invalid shutter state.')
        self.state.pop('mission', None)
        self.state['night'] = dict(
            danger=danger, presence=presence,
            presence_at=previous.get('presence_at', now) if previous.get('presence') == presence else now,
            phase=phase, power=power, brightness=brightness, accent=accent, charge_duration=charge_duration,
            reduced=data['reduced'], monitor=data['monitor'], west=data['west'], east=data['east'],
            since=previous['since'] if previous.get('phase') == phase else now - phase_age,
            overlay=overlay, side=side, species=species, serial=serial, intensity=intensity,
            effect_at=previous['effect_at'] if previous.get('serial') == serial else now - effect_age,
            monitor_at=previous.get('monitor_at', now) if previous.get('monitor') == data['monitor'] else now,
            **sides,
        )
        self.state.update(incident=None, ambient=None, scene=None, tour=None, events=[])

    def shift_signal(self, signal, data, now):
        zone, weather, reduced = data.get('zone'), data.get('weather'), data.get('reduced')
        if (signal not in ('normal','call','responding','clear','critical','breach','complete','offline')
                or zone not in ('triceratops','raptor','rex','brachiosaurus')
                or weather not in ('clear','dusk','storm','night') or type(reduced) is not bool):
            raise ValueError('Invalid shift signal.')
        state = self.state
        previous = state.get('mission', {})
        if previous.get('zone') == zone and previous.get('signal') == signal:
            since = previous['since']
        else:
            since = now
        state['mission'] = dict(signal=signal, zone=zone, weather=weather, reduced=reduced, since=since)
        state.update(incident=None, ambient=None, scene=None, tour=None, events=[])

    def secret(self, key, now):
        self.emit({'denied':'denied','mirror':'footstep','clever':'raptor','ruled':'rex','dna':'arrival','festive':'bells'}.get(key,'restored'),now,key)
        if not self.state['incident']:
            self.state['scene'] = {'kind':'secret','key':key,'start':now,'until':now+16}
        self.log('Archive transmission · '+key)

    def snapshot(self, now, audio=False):
        state = deepcopy(self.state)
        availability={key:self.available(key) and key not in self.failure_until for key in state['circuits']}
        state.update(now=now, started=self.started, available=availability,
                     load=sum(load for key,_,load in self.data['systems'] if availability[key]),
                     kitchenAlert=self.kitchen_alert(now))
        if audio:
            return {key:state[key] for key in ('session','now','weather','main','generator','available','ambient','scene','events','settings','incident','tour')}
        state['room'] = self.room
        return state

    def write(self, now):
        runtime = self.snapshot(now)
        runtime.pop('room',None)
        runtime.pop('logs',None)
        temporary = self.path.with_suffix('.tmp')
        temporary.write_text(json.dumps(runtime,separators=(',',':')),encoding='utf-8')
        temporary.replace(self.path)
