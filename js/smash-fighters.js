// Positions wrap around the strand in turns. Each score returns the strengths
// of two moving layers over a dim team color. t covers one eight-second loop.
const wave = x => .5 + .5 * Math.cos(2 * Math.PI * x);
const band = (x, width = .12) => Math.max(0, 1 - Math.abs(x) / width);
const ring = (x, width) => band(x - Math.round(x), width);
const tail = (x, width = .34) => Math.max(0, 1 - (x - Math.floor(x)) / width) ** 2;
const pulse = x => wave(x) ** 5;
const spark = x => wave(x) ** 24;
const bolt = (a, h, t) => ring(a + .19 * wave(5*h) - t, .09);
const fire = (h, a, t) => wave(h*2 - t + .35*wave(a*5 - h*3 + t)) * (1 - .72*h);
const jump = t => .09 + .8 * Math.abs(Math.sin(Math.PI*t));
const blocks = (h, a) => Math.floor(10*h) + Math.floor(8*a)*.37;

function fighter(name, move, palette, score) {
  const colors = palette.split(' ');
  const [base, body, tip] = colors.map(hex => hex.match(/../g).map(pair => parseInt(pair, 16)));
  function rgb({ height, azimuth, id }, seconds) {
    // Quantize to microseconds so a frame on a step boundary repeats exactly.
    const t = (Math.round(seconds * 1e6) % 8_000_000) / 8_000_000;
    const a = azimuth / (Math.PI * 2) + .5;
    const seed = (id * 619 % 997) / 997;
    const [field, hit] = score(height, a, t, seed);
    const b = Math.min(1, field), c = Math.min(1, hit);
    const dim = .09 + .11 * wave(height - t);
    return base.map((channel, i) => Math.round(
      (channel * dim * (1-b) + body[i] * b) * (1-c) + tip[i] * c));
  }
  return {
    name, move,
    effect: {
      script: 'studio', name: 'Smash · ' + name, detail: move, colors, rgb, recipe: { seconds: 8 },
      preview: (point, seconds) => rgb(point, seconds).map(channel => Math.floor(channel * .28)),
    },
  };
}

// Order follows ssbu.mp4. Nested arrays share one selectable portrait on the grid.
const entries = [
  fighter('Mario', 'Fireball', '164aff ff2100 ffc400', (h,a,t) =>
    [tail(3*t-a,.62)*band(h-jump(6*t),.34), ring(h-jump(6*t),.08)*pulse(a-3*t)+ring(3*h-6*t)*.48]),
  fighter('Donkey Kong', 'Hand Slap', '87320a ff2b00 ffc13c', (h,a,t) =>
    [wave(2*a-2*t)*tail(h+4*t,.6), tail(4*t-1.5*h)*(1-h*.7)]),
  fighter('Link', 'Ancient Arrow', '007b80 00caff fff6af', (h,a,t) =>
    [tail(3*t-h+.18*wave(a*3)), ring(h-3*t,.065)*wave(3*a)+spark(3*a+h-3*t)]),
  fighter('Samus', 'Charge Shot', 'ff4300 00cfff ebffff', (h,a,t) =>
    [band(h-.26,.34)*wave(2*t)*(.4+.6*wave(a-4*t)), tail(2*t-h*.42)*wave(a*2)]),
  fighter('Dark Samus', 'Phazon Laser', '341588 006cff 13ffe5', (h,a,t,r) =>
    [wave(3*h+a+2*t+r*.28), bolt(2*a,h,2*t)*pulse(2*t+h)+spark(r+3*t)*.5]),
  fighter('Yoshi', 'Egg Throw', '00dd20 eaffcb ff5e00', (h,a,t,r) =>
    [band(h-jump(4*t),.23)*wave(a-2*t), spark(r+2*t)+pulse(3*a+2*t)*ring(h+2*t)]),
  fighter('Kirby', 'Inhale', 'dc0066 ff74bd ffe465', (h,a,t,r) =>
    [wave(2*Math.abs(h-.5)+3*t+a), tail(3*t+Math.abs(h-.5)*2+r*.2)*pulse(a+2*t)]),
  fighter('Fox', 'Fire Fox', '31b52c ff5100 fff3a1', (h,a,t) =>
    [fire(h,a,5*t), tail(4*t-h)*pulse(a-h*1.6)]),
  fighter('Pikachu', 'Thunder', 'ff7100 ffee00 ffffff', (h,a,t) =>
    [tail(4*t+h,.53), bolt(a*2,h,2*t)*tail(4*t+h*.44,.47)+pulse(4*t-.44)*band(h,.24)]),
  fighter('Luigi', 'Green Missile', '224bfc 00ff3d daff71', (h,a,t) =>
    [tail(4*t-a,.55)*wave(2*h-2*t), ring(a-4*t)*band(h-.35-.2*wave(t),.22)]),
  fighter('Ness', 'PK Thunder', 'fa1832 403fff 30ffff', (h,a,t) =>
    [wave(6*h-2*t)*.55, bolt(a,h,3*t)*wave(h-3*t)+tail(3*t-a-h)]),
  fighter('Captain Falcon', 'Falcon Punch', '102eff ff2300 ffd900', (h,a,t) =>
    [tail(2*t-.4*h,.7)*wave(a*2-h), tail(2*t-.35*Math.abs(h-.57),.25)*wave(a-h)]),
  fighter('Jigglypuff', 'Sing', 'd0095f ff73ca 88fcff', (h,a,t,r) =>
    [wave(2*h+2*t)*.65, ring(Math.abs(h-.45)*3-2*t,.18)*wave(a+t)+spark(r+t)*.45]),

  fighter('Peach', 'Peach Blossom', 'c40076 ff7dac fff7a8', (h,a,t,r) =>
    [wave(h+2*t+a)*.8, spark(2*t+h+r)*wave(a+t)+ring(2*h+t)*.4]),
  fighter('Daisy', 'Daisy Blossom', 'ff5000 ffc300 fffff0', (h,a,t) =>
    [wave(5*a-t)*wave(h-t), pulse(h*2-3*t+.22*wave(5*a-t))]),
  fighter('Bowser', 'Fire Breath', '07922e ff1900 ffa100', (h,a,t,r) =>
    [fire(h,a,4*t)*1.4, tail(4*t-2*h+.26*wave(a*6)+r*.2)*(1-h)]),
  fighter('Ice Climbers', 'Blizzard', '2b4cff ff7ddf bfffff', (h,a,t,r) =>
    [wave(a-t)*wave(h+2*t), tail(3*t+2*h+r)*.85+ring(2*a+h+t)*.55]),
  fighter('Sheik', 'Needle Storm', '2235be c2caff ff254d', (h,a,t) =>
    [ring(a*3-h*2-5*t,.16), ring(5*h+2*a-5*t)*pulse(a+t)]),
  fighter('Zelda', 'Triforce of Wisdom', 'bb38ff ffbd16 fffed0', (h,a,t) =>
    [wave(3*a+t)*pulse(h-t), ring(h-Math.abs(2*(3*a%1)-1)*.8-.08,.07)*wave(2*t-h)]),
  fighter('Dr. Mario', 'Megavitamins', 'ffea85 006aff ff1239', (h,a,t) =>
    [ring(3*h+2*t,.25)*wave(a*4), ring(3*h+2*t-.26,.25)*wave(a*4)]),
  fighter('Pichu', 'Thunder Jolt', 'ffad00 ffff19 3ddaff', (h,a,t,r) =>
    [bolt(2*a,h,4*t), spark(r+5*t)*wave(2*h-3*t)+tail(3*t-a)*band(h-.14)]),
  fighter('Falco', 'Falco Phantasm', '131aae 007cff e6ffff', (h,a,t) =>
    [tail(5*t-a+.2*h,.6), ring(2*a+h-5*t)*wave(3*h+t)]),
  fighter('Marth', 'Dolphin Slash', '0016b9 28b3ff fffddc', (h,a,t) =>
    [tail(3*t-1.5*h+a,.52), ring(3*t-1.5*h+a,.055)*h]),
  fighter('Lucina', 'Dancing Blade', '291394 4188ff ff5c81', (h,a,t) =>
    [ring(a+1.5*h-4*t,.24), ring(a-1.5*h+4*t)*wave(2*t-h)]),
  fighter('Young Link', 'Fire Arrow', '00b928 ff3700 ffff71', (h,a,t) =>
    [tail(4*t-h,.61)*wave(2*a), ring(4*t-h,.1)*pulse(a*2+.32*h)]),
  fighter('Ganondorf', 'Warlock Punch', '5f1389 9600ff ff6400', (h,a,t) =>
    [wave(2*a+h+2*t)*wave(2*t), tail(2*t-.45*h,.55)*pulse(a+.3*h)]),

  fighter('Mewtwo', 'Shadow Ball', '5800de b039ff ffc7ff', (h,a,t,r) =>
    [wave(2*a-2*t+wave(h+t)), band(h-.5,.4)*pulse(2*t-a)+spark(r-3*t)*.48]),
  fighter('Roy', 'Flare Blade', 'da0000 ff6100 fff181', (h,a,t) =>
    [fire(h,a,3*t), tail(3*t-a-h)*wave(3*t-h)]),
  fighter('Chrom', 'Soaring Slash', '1727a4 b7eaff ffd760', (h,a,t) =>
    [band(h-jump(3*t),.24)*wave(2*a+t), tail(3*t+h*.6)*wave(a-2*h)]),
  fighter('Mr. Game & Watch', 'Judge', '160d38 8487ae ffffff', (h,a,t) =>
    [ring(blocks(h,a)/9-Math.floor(t*9)/9,.2), pulse(9*h-Math.floor(t*9)*.37)*pulse(2*t)]),
  fighter('Meta Knight', 'Mach Tornado', '160363 6e39ff ffc841', (h,a,t) =>
    [wave(a*3-h*4+5*t), ring(a*2-h*3+6*t,.09)]),
  fighter('Pit', 'Palutena Bow', '429dff fff3bc 00ffff', (h,a,t) =>
    [wave(2*a+t)*pulse(h-t), ring(h-3*t+.17*wave(a+t))]),
  fighter('Dark Pit', 'Electroshock Arm', '360962 9323dd ff5798', (h,a,t) =>
    [wave(2*h-a+3*t), bolt(a,h,-2*t)*pulse(3*t-h*.5)]),
  fighter('Zero Suit Samus', 'Plasma Whip', '0054ff 00e3ff fff73a', (h,a,t) =>
    [tail(3*t-2*a+h), ring(h-.2-.6*wave(a-3*t),.075)]),
  fighter('Wario', 'Wario Bike', '6912d8 ffdd00 ff5e00', (h,a,t,r) =>
    [tail(3*t-a-h*.4,.6), tail(6*t-a-h+r*.21)*band(h-.24,.23)]),
  fighter('Snake', 'C4', '256047 f92600 ffc664', (h,a,t,r) =>
    [pulse(4*t)*pulse(a*3+h)*.75, tail(2*t-.7*Math.abs(h-.32)-r*.13,.42)]),
  fighter('Ike', 'Eruption', '142992 ff3900 ffca27', (h,a,t,r) =>
    [tail(2*t-h*.65,.72)*(.5+fire(h,a,4*t)), ring(2*t-h*.65+r*.13)*wave(4*a)]),
  [
    fighter('Pokémon Trainer', 'Triple Finish', '0064ff 13ef30 ff4500', (h,a,t) =>
      [wave(2*a-h+t)*wave(t-.33), pulse(2*a+h-t)*wave(t-.66)+ring(h-3*t)*.5]),
    fighter('Squirtle', 'Waterfall', '0021cc 00aaff dfffff', (h,a,t,r) =>
      [wave(h*3-4*t+.2*wave(3*a)), tail(3*t-h*2+r)*h]),
    fighter('Ivysaur', 'Vine Whip', '007442 70ff00 ff468c', (h,a,t) =>
      [ring(a*2-h*3-2*t,.3), pulse(2*a-2*t)*band(h-jump(2*t),.25)]),
    fighter('Charizard', 'Flare Blitz', 'e62c00 ff8000 fff04c', (h,a,t) =>
      [fire(h,a,6*t), tail(5*t-a-h*.57,.51)*wave(a-h-3*t)]),
  ],
  fighter('Diddy Kong', 'Rocketbarrel Boost', 'fa0700 ffad00 ffff70', (h,a,t) =>
    [tail(3*t-h,.52)*pulse(2*a-t), ring(3*t-h)*wave(2*a-t)]),

  fighter('Lucas', 'PK Freeze', 'ff5910 008cff aaffff', (h,a,t,r) =>
    [pulse(2*t+h*.45)*wave(3*a+r*.18), ring(2*t+h*.45+.15*r)*.9+spark(r+2*t)*.35]),
  fighter('Sonic', 'Spin Dash', '001ede 079dff ffde00', (h,a,t) =>
    [tail(6*t-a-1.3*h,.66), ring(h*4-t)*pulse(a-3*t)]),
  fighter('King Dedede', 'Gordo Throw', 'cf0029 ffc200 ffffff', (h,a,t) =>
    [wave(2*h+t)*wave(a-t), band(h-jump(5*t),.16)*pulse(2*a-3*t)]),
  [
    fighter('Olimar', 'Pikmin Throw', 'ff2320 ffda00 008bff', (h,a,t) =>
      [band(h-jump(4*t),.2)*wave(3*a), band(h-jump(4*t-.27),.17)*wave(3*a+.33)]),
    fighter('Alph', 'Winged Pikmin', '0f45fc ff50c7 eaffff', (h,a,t,r) =>
      [wave(2*a+2*t)*tail(3*t-h), spark(r+h-2*t)+ring(h-2*t)*wave(a)]),
  ],
  fighter('Lucario', 'Aura Sphere', '00246a 005dff 62ffff', (h,a,t) =>
    [wave(a-3*t)*wave(h-t), pulse(2*t-1.6*Math.abs(h-.53))*wave(2*a+t)]),
  fighter('R.O.B.', 'Robo Beam', 'c81515 f82e00 aaffff', (h,a,t) =>
    [ring(2*a-t,.27)*wave(7*h), ring(h-2*t,.05)+ring(a-2*t,.05)*wave(3*t)]),
  fighter('Toon Link', 'Boomerang', '01b230 ffca00 c0fffb', (h,a,t) =>
    [wave(3*h-a+t), tail(wave(t)-a-.2*wave(h))]),
  fighter('Wolf', 'Wolf Flash', '6d00d1 2f3afa ff1258', (h,a,t) =>
    [tail(3*t+a+h*.7), ring(a+h*.7+3*t)*wave(4*h+2*t)]),
  fighter('Villager', 'Timber', '813610 00fb59 ff1c17', (h,a,t,r) =>
    [band(h-wave(t),.37)*(.6+.4*wave(5*a)), pulse(2*h+2*t+r)*wave(t)*h]),
  fighter('Mega Man', 'Metal Blade', '0019ed 009dff c7fdff', (h,a,t) =>
    [wave(2*h-2*t)*wave(a+t), ring(a*4+6*t)*band(h-wave(2*t),.32)]),
  fighter('Wii Fit Trainer', 'Deep Breathing', '00aaa0 abffff ff9524', (h,a,t) =>
    [wave(t)*wave(h-.5), ring(1.4*Math.abs(h-.5)-.65*wave(t),.15)]),
  fighter('Rosalina & Luma', 'Star Bits', '007bbe 00edc6 ffe200', (h,a,t,r) =>
    [wave(a+h*2-t)*.66, pulse(a+h-2*t)*band(h-.56,.4)+spark(r+2*t)]),
  fighter('Little Mac', 'Rising Uppercut', '057326 13ff34 ff39a1', (h,a,t) =>
    [tail(4*t-h,.52)*wave(2*a-2*t), ring(2*t-h*.6,.19)*pulse(a-.5*h)]),

  fighter('Greninja', 'Water Shuriken', '0c22b9 00cdff ff528b', (h,a,t) =>
    [pulse(4*a+5*t-h)*wave(h-t), tail(3*t-h)*wave(2*a-t)]),
  fighter('Palutena', 'Black Hole Laser', '00b873 7724ff ffe45a', (h,a,t) =>
    [wave(a*2+Math.abs(.5-h)*4+4*t), tail(2*t-h*.3)*wave(3*a)]),
  fighter('PAC-MAN', 'Power Pellet', 'ff5900 ffea00 ffffff', (h,a,t) =>
    [tail(3*t-a-h,.52), spark(9*(a+h))*wave(a+h-3*t-.22)]),
  fighter('Robin', 'Arcfire', '4903b1 ff3200 ffed27', (h,a,t) =>
    [fire(h,a,4*t)*wave(a-t), bolt(2*a,h,t)*wave(3*t+h)]),
  fighter('Shulk', 'Monado Arts', 'ed0515 126aff 54ff47', (h,a,t) =>
    [wave(t-.33)*wave(2*a-h+2*t), wave(t-.67)*pulse(2*h-3*t)+ring(a+h*2-t)]),
  [
    fighter('Bowser Jr.', 'Shadow Mario Paint', 'ff7900 00ff2e 098cff', (h,a,t,r) =>
      [wave(3*a-h*2+t+r*.19), pulse(2*h+a-2*t+.13*r)]),
    fighter('Larry', 'Clown Kart Dash', '00adff 31ff47 e0ffff', (h,a,t) =>
      [tail(4*t-a)*wave(2*h), ring(a-4*t)*wave(h*3+.1)]),
    fighter('Roy Koopa', 'Clown Cannon', 'e312ac 883bff ffd700', (h,a,t) =>
      [wave(a+3*t)*band(h-.35,.33), pulse(a-3*t)*ring(h-jump(3*t))]),
    fighter('Wendy', 'Golden Rings', 'ff1880 ffb900 fff4b0', (h,a,t) =>
      [ring(4*h+2*t,.28), pulse(4*h+2*t)*pulse(a*2-t)]),
    fighter('Iggy', 'Mechakoopa', '2da20d 99ff09 ff6300', (h,a,t) =>
      [wave(blocks(h,a)+3*t), tail(3*t-h)*ring(4*a+h)]),
    fighter('Morton', 'Heavy Landing', '464856 dedede ff9d00', (h,a,t) =>
      [tail(3*t+h)*wave(2*a), tail(3*t-.5*h,.53)*(1-h)]),
    fighter('Lemmy', 'Bouncing Ball', 'ffad00 1dff30 ff195c', (h,a,t) =>
      [band(h-jump(5*t),.22), ring(a+2*t)*band(h-jump(5*t+.33),.28)]),
    fighter('Ludwig', 'Magic Volley', '1530ec 00baff fff069', (h,a,t) =>
      [wave(4*a-2*t)*wave(h*2+t), pulse(3*h+2*t)*ring(a-h*2-t)]),
  ],
  fighter('Duck Hunt', 'Trick Shot', 'ce5100 ff1727 fffac7', (h,a,t,r) =>
    [band(h-jump(3*t),.16), tail(3*t-.38*h-.14*r)*wave(3*a)]),
  fighter('Ryu', 'Hadoken', 'ce0500 1484ff d6ffff', (h,a,t) =>
    [tail(3*t-a,.72)*band(h-.48,.36), pulse(a-3*t)*band(h-.48,.18)]),
  fighter('Ken', 'Shoryuken', 'df0700 ff4b00 fff342', (h,a,t) =>
    [fire(h,a,5*t), tail(4*t-h)*wave(2*a-2*h)]),
  fighter('Cloud', 'Cross Slash', '113eb6 00fa90 d6ffff', (h,a,t) =>
    [ring(h*1.7+a-3*t,.23), ring(h*1.7-a+3*t,.08)+ring(a+2*t)*pulse(3*t)]),
  fighter('Corrin', 'Torrential Roar', '611872 00b8fc f4ffff', (h,a,t) =>
    [wave(3*h+2*t+wave(a)), tail(2*t-Math.abs(h-.5)*2)*wave(a*2-t)]),
  fighter('Bayonetta', 'Witch Time', '3500a7 ae16ff ff1457', (h,a,t) =>
    [wave(2*a+h-2*t-.3*wave(t)), ring(a*3+h-3*wave(t))*wave(2*h-t)]),
  fighter('Inkling', 'Splattershot', 'ff4c00 ff7200 251eff', (h,a,t,r) =>
    [wave(h*3+2*t+r*.3), pulse(a*2+h*3-2*t+r*.35)+spark(r+4*t)]),

  fighter('Ridley', 'Plasma Breath', '5d09af ff3500 fff14d', (h,a,t) =>
    [fire(h,a,3*t)*wave(2*a), pulse(5*h+6*t)*tail(2*t-a,.55)]),
  fighter('Simon', 'Holy Water', 'ac5200 ff3300 ffff79', (h,a,t,r) =>
    [fire(h,a,4*t)*tail(2*t,.8), spark(r+h-3*t)*wave(2*t)+ring(h+2*t)*.5]),
  fighter('Richter', 'Grand Cross', '1728b5 00abff ffffff', (h,a,t) =>
    [ring(2*a+t,.24), (ring(2*a+t,.06)+band(h-.64,.09))*wave(2*t)]),
  fighter('King K. Rool', 'Crownerang', '0a9400 ffb200 ff1d00', (h,a,t) =>
    [tail(wave(2*t)-a,.62)*band(h-.68,.38), wave(4*a+2*t)*ring(h-t)]),
  fighter('Isabelle', 'Fishing Rod', 'ffaa00 ffee77 00d890', (h,a,t) =>
    [wave(h+2*t)*wave(a*3), band(h-jump(2*t),.16)*wave(a+t)+ring(a-.12*wave(h+t))*.5]),
  fighter('Incineroar', 'Darkest Lariat', '8a001a ff1d00 ff8b00', (h,a,t) =>
    [wave(3*a-6*t)*wave(h-.5), tail(5*t-2*a,.56)*band(h-.48,.2)]),
  fighter('Piranha Plant', 'Poison Breath', '009020 e71217 ac16ff', (h,a,t,r) =>
    [band(h-jump(2*t),.25)*wave(a+2*t), wave(h*2-2*t+r*.26)*h]),
  fighter('Joker', 'All-Out Attack', '25005e f8000e eaf6ff', (h,a,t) =>
    [tail(3*t-a-2*h,.7), ring(a+3*h-4*t,.06)*wave(2*t)]),
  fighter('Hero', 'Gigaslash', '7020de 0b90ff ffc731', (h,a,t) =>
    [wave(h-a+2*t), tail(2*t-h-.4*wave(a))]),
  fighter('Banjo & Kazooie', 'Wonderwing', 'bd3700 ff1514 ffd000', (h,a,t,r) =>
    [wave(2*a+h-3*t), tail(3*t-h-a,.52)+spark(2*t+r)*.56]),
  fighter('Terry', 'Power Wave', 'e51000 ff7600 d5faff', (h,a,t) =>
    [tail(4*t-a-.3*wave(2*h))*(1-h), ring(h-4*t)*wave(a+2*t)]),
  fighter('Byleth', 'Sword of the Creator', '00856e f84c00 ffe79c', (h,a,t) =>
    [ring(a-h*2-2*t,.28), ring(a-h*2-2*t,.085)*wave(8*h-3*t)]),
  fighter('Min Min', 'ARMS Rush', 'ff8000 e1ff00 0dff70', (h,a,t) =>
    [ring(a*2-h*(4+2*wave(2*t)),.26), band(h-wave(2*t),.13)*wave(2*a)]),

  [
    fighter('Steve', 'Mine', '00b8b2 5531ed 63ffff', (h,a,t) =>
      [wave(blocks(h,a)*.42-t), pulse(blocks(h,a)*.63+3*t)]),
    fighter('Alex', 'Craft', '049044 ff7700 fff27b', (h,a,t) =>
      [wave(blocks(h,a)*.63+2*t), tail(3*t-.14*Math.floor(9*h))*wave(4*a)]),
    fighter('Zombie', 'Nightfall', '4505ae 009898 79ff00', (h,a,t) =>
      [wave(blocks(h,a)*.24+t), ring(2*a+Math.floor(8*h)*.05-2*t,.18)]),
    fighter('Enderman', 'Teleport', '230340 7000de fc5aff', (h,a,t,r) =>
      [pulse(blocks(h,a)*.83+2*t), spark(r+3*t)+ring(2*a-t)*band(h-.77)]),
  ],
  fighter('Sephiroth', 'Supernova', '270149 6923d9 ffd99b', (h,a,t,r) =>
    [wave(a-t)*pulse(h-2*t), tail(2*t-Math.abs(h-.54)*.85-r*.12,.55)]),
  [
    fighter('Pyra', 'Flame Nova', 'e00018 ff5100 ffec43', (h,a,t) =>
      [fire(h,a,5*t), tail(3*t-Math.abs(h-.45)*1.6)*wave(2*a-3*t)]),
    fighter('Mythra', 'Photon Edge', '00ac88 ffdc24 ffffff', (h,a,t) =>
      [wave(a*3-4*t+h), ring(a*2-h*3-5*t)*wave(h-2*t)+spark(a+h+4*t)]),
  ],
  fighter('Kazuya', 'Devil Blaster', '840018 7300ff ff2a20', (h,a,t) =>
    [bolt(2*a,h,3*t)*wave(h+2*t)+.34*wave(a-h+2*t), ring(2*a-h+2*t,.12)*pulse(3*t)]),
  fighter('Sora', 'Firaga · Thundaga · Blizzaga', 'ff3600 fff43a 26dfff', (h,a,t,r) =>
    [wave(t-.34)*(bolt(a,h,2*t)+tail(4*t+h)), wave(t-.68)*(wave(3*h+t)+spark(r+2*t))]),
  fighter('Mii Brawler', 'Onslaught', 'ed0000 ff5500 ffffff', (h,a,t) =>
    [pulse(4*t-h)*wave(2*a+t), tail(5*t-h)*wave(a-3*t)]),
  fighter('Mii Swordfighter', 'Gale Strike', '002ad4 04baff fff467', (h,a,t) =>
    [tail(4*t-2*h+a,.67), ring(2*a+h*3-4*t)*wave(2*t)]),
  fighter('Mii Gunner', 'Charge Blast', 'fe6000 ffc400 23faff', (h,a,t) =>
    [pulse(a+2*t)*wave(3*t), tail(3*t-.6*h)*pulse(2*a+.5*h)]),
];

let clip = 0;
export const roster = entries.map((entry, tile) => {
  const group = Array.isArray(entry) ? entry : [entry];
  // Only the Trainer has a recording and panel for the entire team.
  const team = group[0].name === 'Pokémon Trainer';
  const choices = group.map((item, index) => ({ ...item, tile, index, clip: clip + (team ? 0 : index) }));
  clip += team ? 1 : group.length;
  return choices;
});

export const fighters = roster.flat();
export const byLabel = new Map(fighters.map(f => [f.effect.name, f]));
export function randomFighter(random = Math.random) {
  const slot = roster[Math.floor(random() * roster.length)];
  return slot[Math.floor(random() * slot.length)];
}
