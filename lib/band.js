// One colour per distance, the same everywhere: the filter's own names. Anything without a number has none.
export const band = (d) => {
  const km = parseFloat(d);
  return !km ? undefined : km > 42.2 ? 'ultra' : km === 42.2 ? 'marathon' : km >= 20 ? 'half-marathon' : km >= 10 ? '10k' : '5k';
};
