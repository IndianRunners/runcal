// RunCal data layer.
// Races are seeded from organiser pages (see data/sources.md for the URL behind
// every date). People and shakeouts are sample data for this preview build.

export const cities = [
  'Pune',
  'Mumbai',
  'Bengaluru',
  'New Delhi',
  'Hyderabad',
  'Kolkata',
  'Chennai',
  'Nagpur',
  'Nashik',
  'Thane',
  'Ahmedabad',
  'Indore',
];

export const races = [
  {
    slug: 'tata-steel-world-25k-kolkata',
    name: 'Tata Steel World 25K Kolkata',
    city: 'Kolkata',
    state: 'West Bengal',
    date: '2026-12-20',
    dateStatus: 'confirmed',
    distances: ['25K', '10K', '5K'],
    km: [25, 10, 5],
    blurb:
      "Kolkata's flagship road race, eleventh edition, on the third Sunday of December.",
    sourceUrl: 'https://tsw25k.impact360.org.in/',
    sourceLabel: 'TSW25K (Impact 360 Foundation)',
  },
  {
    slug: 'tata-mumbai-marathon',
    name: 'Tata Mumbai Marathon',
    city: 'Mumbai',
    state: 'Maharashtra',
    date: '2027-01-17',
    dateStatus: 'confirmed',
    distances: ['42.2K', '21.1K', '10K'],
    km: [42.2, 21.1, 10],
    blurb:
      "India's biggest marathon. Twenty-second edition, World Athletics Gold Label, 42K to 10K.",
    sourceUrl:
      'https://timesofindia.indiatimes.com/city/mumbai/tata-mumbai-marathon-to-return-on-jan-17-registrations-open/articleshow/132785718.cms',
    sourceLabel: 'Procam / Times of India, 1 Aug 2026',
  },
  {
    slug: 'sbi-green-marathon-pune',
    name: 'SBI Green Marathon Pune',
    city: 'Pune',
    state: 'Maharashtra',
    date: '2027-01-31',
    dateStatus: 'confirmed',
    distances: ['21.1K', '10K', '5K'],
    km: [21.1, 10, 5],
    blurb:
      'Half marathon, 10K and 5K from PWD Ground, the Pune leg of a 17-city series.',
    sourceUrl: 'https://www.greenmarathon.in/cities/pune',
    sourceLabel: 'SBI Green Marathon, Pune city page',
  },
  {
    slug: 'punekar-half-marathon',
    name: 'Punekar Half Marathon',
    city: 'Pune',
    state: 'Maharashtra',
    date: '2027-02-07',
    dateStatus: 'confirmed',
    distances: ['21.1K', '10K', '5K'],
    km: [21.1, 10, 5],
    blurb:
      'Fourth edition in Kharadi. Half marathon, timed 10K and a 5K family run.',
    sourceUrl: 'https://alpharacingsolution.com/e/punekar-half-marathon-2027',
    sourceLabel: 'Alpha Racing Solution event page',
  },
  {
    slug: 'tata-ultra-marathon',
    name: 'Tata Ultra Marathon',
    city: 'Lonavala',
    state: 'Maharashtra',
    date: '2027-02-21',
    dateStatus: 'confirmed',
    distances: ['50K', '35K'],
    km: [50, 35],
    blurb:
      'The hills above Lonavala. 50K and 35K, both flagged off in the small hours of Sunday morning.',
    sourceUrl: 'https://tataultra.com/race.html',
    sourceLabel: 'Tata Ultra Marathon race details',
  },
  {
    slug: 'cognizant-new-delhi-marathon',
    name: 'Cognizant New Delhi Marathon',
    city: 'New Delhi',
    state: 'Delhi',
    date: '2027-02-28',
    dateStatus: 'confirmed',
    distances: ['42.2K', '21.1K', '10K', '5K'],
    km: [42.2, 21.1, 10, 5],
    blurb:
      'Twelfth edition of the national marathon, starting and finishing at Jawaharlal Nehru Stadium.',
    sourceUrl: 'https://www.newdelhimarathon.com/',
    sourceLabel: 'New Delhi Marathon',
  },
  {
    slug: 'pune-womens-half-marathon',
    name: "Pune Women's Half Marathon",
    city: 'Pune',
    state: 'Maharashtra',
    date: '2027-03-21',
    dateStatus: 'confirmed',
    distances: ['21.1K', '10K', '5K'],
    km: [21.1, 10, 5],
    blurb: 'A women-only race morning in Pune: half marathon, 10K and 5K.',
    sourceUrl: 'https://www.racesindia.com/races/global-women-s-half-marathon/2027',
    sourceLabel: 'RacesIndia listing, organiser date',
  },
  {
    slug: 'tcs-world-10k-bengaluru',
    name: 'TCS World 10K Bengaluru',
    city: 'Bengaluru',
    state: 'Karnataka',
    date: '2027-04-25',
    dateStatus: 'confirmed',
    distances: ['10K'],
    km: [10],
    blurb: "Bengaluru's 10K morning, and the fastest road race in the country.",
    sourceUrl: 'https://www.racesindia.com/races/tcs-world-10k-bengaluru/2027',
    sourceLabel: 'RacesIndia listing',
  },
  {
    slug: 'nmdc-hyderabad-marathon',
    name: 'NMDC Hyderabad Marathon',
    city: 'Hyderabad',
    state: 'Telangana',
    date: '2027-08-28',
    dateStatus: 'provisional',
    dateNote:
      'Listed as 28 August 2027 in the AIMS calendar. The organiser has not published the date yet, so treat it as provisional.',
    distances: ['42.2K', '21.1K'],
    km: [42.2, 21.1],
    blurb: 'The full and the half through Hyderabad, late in the monsoon.',
    sourceUrl: 'https://aims-worldrunning.org/races/10253.html',
    sourceLabel: 'AIMS race listing',
  },
];

// Races whose next edition has no announced date. Shown separately rather than
// given a made-up date.
export const undatedRaces = [
  {
    slug: 'pune-international-marathon',
    name: 'Pune International Marathon',
    city: 'Pune',
    state: 'Maharashtra',
    note: 'The 40th edition ran on 6 December 2026 at Baburao Sanas Ground. The 2027 date has not been announced.',
    sourceUrl: 'https://www.marathonpune.com/',
    sourceLabel: 'Pune International Marathon',
  },
  {
    slug: 'satara-hill-half-marathon',
    name: 'PBG Satara Hill Half Marathon',
    city: 'Satara',
    state: 'Maharashtra',
    note: 'The 2026 edition has been run. The 2027 date has not been announced.',
    sourceUrl: 'https://marathonscout.com/races/pbg-satara-hill-half-marathon',
    sourceLabel: 'Marathon Scout listing',
  },
];

// ---------------------------------------------------------------- sample people

const FIRST = [
  'Aditi', 'Rohan', 'Meera', 'Karan', 'Sneha', 'Arjun', 'Priya', 'Nikhil',
  'Tanvi', 'Siddharth', 'Isha', 'Varun', 'Neha', 'Aditya', 'Ritika', 'Omkar',
  'Shreya', 'Kunal', 'Anjali', 'Rahul', 'Divya', 'Sameer', 'Pooja', 'Vikram',
  'Nandini', 'Harsh', 'Ketaki', 'Manish', 'Sanya', 'Pranav', 'Ira', 'Tejas',
  'Gauri', 'Abhishek', 'Mitali', 'Yash', 'Radhika', 'Sagar', 'Aarti', 'Dhruv',
  'Swara', 'Aniket', 'Bhavya', 'Rohit', 'Chaitali', 'Naveen', 'Pallavi', 'Girish',
  'Ruchi', 'Suraj', 'Madhura', 'Aman',
];
const LAST = ['A', 'B', 'C', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'M', 'N', 'P', 'R', 'S', 'T', 'V', 'W', 'Y', 'Z'];
const CITY_PLAN = [
  ['Pune', 26], ['Mumbai', 16], ['Bengaluru', 12], ['New Delhi', 10],
  ['Hyderabad', 9], ['Kolkata', 8], ['Chennai', 5], ['Nagpur', 4],
  ['Nashik', 4], ['Thane', 4], ['Ahmedabad', 3], ['Indore', 3],
];
const NOTES = [
  'Sub-2 half', 'Marathon PB 3:48', 'First marathon', 'Trains at 5am',
  'Chasing a sub-4', 'Runs with a club', 'Trails on weekends', 'Second race ever',
  'Paced a friend last year', 'Here for the breakfast',
];

export const runners = (() => {
  const out = [];
  let i = 0;
  for (const [city, count] of CITY_PLAN) {
    for (let n = 0; n < count; n++) {
      out.push({
        id: `r${i}`,
        name: `${FIRST[i % FIRST.length]} ${LAST[(i * 7) % LAST.length]}.`,
        city,
        note: NOTES[i % NOTES.length],
      });
      i++;
    }
  }
  return out;
})();

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededShuffle(list, seed) {
  const out = list.slice();
  let s = seed || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    const j = s % (i + 1);
    const t = out[i]; out[i] = out[j]; out[j] = t;
  }
  return out;
}

function peopleFor(slug, size) {
  const seed = hash(slug);
  const count = size || 22 + (seed % 19);
  return seededShuffle(runners, seed).slice(0, count);
}

export const racePeople = Object.fromEntries(
  races.map((race) => [race.slug, peopleFor(race.slug)]),
);

// ------------------------------------------------------------------- shakeouts

const shakeoutSeeds = [
  {
    slug: 'pune-30k-tmm-tune-up',
    race: 'tata-mumbai-marathon',
    city: 'Pune',
    title: '30K tune-up, then breakfast',
    date: '2027-01-10',
    time: '05:45',
    durationMins: 210,
    place: 'Saras Baug main gate, Pune',
    mapsQuery: 'Saras Baug, Pune',
    host: 'Meera K.',
    note: 'Three weeks out from Mumbai. Steady 30K on the road, walking the last 2K. All paces welcome, we regroup at the end.',
    size: 11,
  },
  {
    slug: 'mumbai-day-before-5k',
    race: 'tata-mumbai-marathon',
    city: 'Mumbai',
    title: 'Day-before shakeout, 5K easy',
    date: '2027-01-16',
    time: '06:30',
    durationMins: 60,
    place: 'Priyadarshini Park gate, Mumbai',
    mapsQuery: 'Priyadarshini Park, Mumbai',
    host: 'Rohan B.',
    note: 'Nothing hard the day before. Easy 5K with strides, then a coffee and route talk for anyone running their first Mumbai.',
    size: 9,
  },
  {
    slug: 'kolkata-10k-route-recon',
    race: 'tata-steel-world-25k-kolkata',
    city: 'Kolkata',
    title: 'Route recon 10K',
    date: '2026-12-17',
    time: '05:30',
    durationMins: 90,
    place: 'Victoria Memorial north gate, Kolkata',
    mapsQuery: 'Victoria Memorial, Kolkata',
    host: 'Aditya N.',
    note: 'A week out. Easy 10K over the back half of the course so nobody is guessing on race morning.',
    size: 8,
  },
  {
    slug: 'pune-green-half-long-run',
    race: 'sbi-green-marathon-pune',
    city: 'Pune',
    title: 'Long run, 18K',
    date: '2027-01-24',
    time: '05:45',
    durationMins: 150,
    place: 'PWD Ground gate, Pune',
    mapsQuery: 'PWD Ground, Pune',
    host: 'Ketaki S.',
    note: 'Last long run before Pune. 18K, water at 6K and 12K. Slower group goes at 6:15 pace.',
    size: 13,
  },
  {
    slug: 'pune-kharadi-course-preview',
    race: 'punekar-half-marathon',
    city: 'Pune',
    title: 'Kharadi course preview',
    date: '2027-01-31',
    time: '06:00',
    durationMins: 100,
    place: 'Kharadi bypass junction, Pune',
    mapsQuery: 'Kharadi, Pune',
    host: 'Omkar D.',
    note: 'Run the half route once before race day. 14K of it, at easy pace, then a look at the finish.',
    size: 7,
  },
  {
    slug: 'lonavala-hill-repeats',
    race: 'tata-ultra-marathon',
    city: 'Pune',
    title: 'Hill repeats, 4 x 1K',
    date: '2027-02-07',
    time: '05:30',
    durationMins: 120,
    place: 'Sinhagad base, Pune',
    mapsQuery: 'Sinhagad Fort base, Pune',
    host: 'Sagar V.',
    note: 'For anyone doing the 35K or 50K. Four climbs, easy down, done before the heat.',
    size: 6,
  },
  {
    slug: 'delhi-race-week-10k',
    race: 'cognizant-new-delhi-marathon',
    city: 'New Delhi',
    title: 'Race week 10K',
    date: '2027-02-24',
    time: '06:00',
    durationMins: 80,
    place: 'Nehru Park gate, New Delhi',
    mapsQuery: 'Nehru Park, New Delhi',
    host: 'Aman G.',
    note: 'Easy 10K midweek, four days out. Pace groups for 3:30 and 4:00 marathoners.',
    size: 10,
  },
  {
    slug: 'bengaluru-10k-sharpener',
    race: 'tcs-world-10k-bengaluru',
    city: 'Bengaluru',
    title: '10K sharpener',
    date: '2027-04-18',
    time: '05:45',
    durationMins: 75,
    place: "Cubbon Park, Queen's Statue, Bengaluru",
    mapsQuery: "Cubbon Park Queen's Statue, Bengaluru",
    host: 'Nandini P.',
    note: 'One week out. 2K warm-up, 6 x 800m at goal 10K pace, jog home.',
    size: 9,
  },
];

export const shakeouts = shakeoutSeeds.map((s) => ({
  ...s,
  people: seededShuffle(
    runners.filter((r) => r.city === s.city),
    hash(s.slug),
  ).slice(0, s.size),
}));

export function raceBySlug(slug) {
  return races.find((r) => r.slug === slug) || null;
}

export function shakeoutBySlug(slug) {
  return shakeouts.find((s) => s.slug === slug) || null;
}

export function shakeoutsForRace(slug) {
  return shakeouts.filter((s) => s.race === slug);
}
