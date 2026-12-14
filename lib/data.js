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

// The people layer starts empty on purpose. There is no shared backend yet, so
// there are no other runners to show: a race page shows only your own "I'm going"
// mark, which is stored on the device. Shakeouts have no data either, so the race
// page carries the empty state and the /shakeout route returns when the first real
// one exists.

export function raceBySlug(slug) {
  return races.find((r) => r.slug === slug) || null;
}

