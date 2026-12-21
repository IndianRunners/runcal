// A club's page lists the open runs or rides whose host named the club in "Hosted by",
// however they spaced or capitalised it, alone or with another club.
// shortcut: any host can name any club; check membership if a club ever finds a stranger's run on its page.
const plain = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const byClub = (run, club) => (run.kind === 'ride') === (club.kind === 'ride') && plain(run.hosted_by).includes(plain(club.name));
