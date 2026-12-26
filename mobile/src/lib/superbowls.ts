// Todos los Super Bowls (I–LX). `season` = año de la temporada; el juego se jugó al año siguiente.
// Las abreviaturas son de la franquicia actual (p. ej. los Colts de Baltimore → IND).
export interface SuperBowl {
  n: string;
  season: number;
  winner: string;
  ws: number;
  loser: string;
  ls: number;
  mvp: string;
}

// [número, temporada, campeón, puntos, subcampeón, puntos, MVP]
const RAW: [string, number, string, number, string, number, string][] = [
  ["I", 1966, "GB", 35, "KC", 10, "Bart Starr"], ["II", 1967, "GB", 33, "LV", 14, "Bart Starr"],
  ["III", 1968, "NYJ", 16, "IND", 7, "Joe Namath"], ["IV", 1969, "KC", 23, "MIN", 7, "Len Dawson"],
  ["V", 1970, "IND", 16, "DAL", 13, "Chuck Howley"], ["VI", 1971, "DAL", 24, "MIA", 3, "Roger Staubach"],
  ["VII", 1972, "MIA", 14, "WSH", 7, "Jake Scott"], ["VIII", 1973, "MIA", 24, "MIN", 7, "Larry Csonka"],
  ["IX", 1974, "PIT", 16, "MIN", 6, "Franco Harris"], ["X", 1975, "PIT", 21, "DAL", 17, "Lynn Swann"],
  ["XI", 1976, "LV", 32, "MIN", 14, "Fred Biletnikoff"], ["XII", 1977, "DAL", 27, "DEN", 10, "Harvey Martin / Randy White"],
  ["XIII", 1978, "PIT", 35, "DAL", 31, "Terry Bradshaw"], ["XIV", 1979, "PIT", 31, "LAR", 19, "Terry Bradshaw"],
  ["XV", 1980, "LV", 27, "PHI", 10, "Jim Plunkett"], ["XVI", 1981, "SF", 26, "CIN", 21, "Joe Montana"],
  ["XVII", 1982, "WSH", 27, "MIA", 17, "John Riggins"], ["XVIII", 1983, "LV", 38, "WSH", 9, "Marcus Allen"],
  ["XIX", 1984, "SF", 38, "MIA", 16, "Joe Montana"], ["XX", 1985, "CHI", 46, "NE", 10, "Richard Dent"],
  ["XXI", 1986, "NYG", 39, "DEN", 20, "Phil Simms"], ["XXII", 1987, "WSH", 42, "DEN", 10, "Doug Williams"],
  ["XXIII", 1988, "SF", 20, "CIN", 16, "Jerry Rice"], ["XXIV", 1989, "SF", 55, "DEN", 10, "Joe Montana"],
  ["XXV", 1990, "NYG", 20, "BUF", 19, "Ottis Anderson"], ["XXVI", 1991, "WSH", 37, "BUF", 24, "Mark Rypien"],
  ["XXVII", 1992, "DAL", 52, "BUF", 17, "Troy Aikman"], ["XXVIII", 1993, "DAL", 30, "BUF", 13, "Emmitt Smith"],
  ["XXIX", 1994, "SF", 49, "LAC", 26, "Steve Young"], ["XXX", 1995, "DAL", 27, "PIT", 17, "Larry Brown"],
  ["XXXI", 1996, "GB", 35, "NE", 21, "Desmond Howard"], ["XXXII", 1997, "DEN", 31, "GB", 24, "Terrell Davis"],
  ["XXXIII", 1998, "DEN", 34, "ATL", 19, "John Elway"], ["XXXIV", 1999, "LAR", 23, "TEN", 16, "Kurt Warner"],
  ["XXXV", 2000, "BAL", 34, "NYG", 7, "Ray Lewis"], ["XXXVI", 2001, "NE", 20, "LAR", 17, "Tom Brady"],
  ["XXXVII", 2002, "TB", 48, "LV", 21, "Dexter Jackson"], ["XXXVIII", 2003, "NE", 32, "CAR", 29, "Tom Brady"],
  ["XXXIX", 2004, "NE", 24, "PHI", 21, "Deion Branch"], ["XL", 2005, "PIT", 21, "SEA", 10, "Hines Ward"],
  ["XLI", 2006, "IND", 29, "CHI", 17, "Peyton Manning"], ["XLII", 2007, "NYG", 17, "NE", 14, "Eli Manning"],
  ["XLIII", 2008, "PIT", 27, "ARI", 23, "Santonio Holmes"], ["XLIV", 2009, "NO", 31, "IND", 17, "Drew Brees"],
  ["XLV", 2010, "GB", 31, "PIT", 25, "Aaron Rodgers"], ["XLVI", 2011, "NYG", 21, "NE", 17, "Eli Manning"],
  ["XLVII", 2012, "BAL", 34, "SF", 31, "Joe Flacco"], ["XLVIII", 2013, "SEA", 43, "DEN", 8, "Malcolm Smith"],
  ["XLIX", 2014, "NE", 28, "SEA", 24, "Tom Brady"], ["50", 2015, "DEN", 24, "CAR", 10, "Von Miller"],
  ["LI", 2016, "NE", 34, "ATL", 28, "Tom Brady"], ["LII", 2017, "PHI", 41, "NE", 33, "Nick Foles"],
  ["LIII", 2018, "NE", 13, "LAR", 3, "Julian Edelman"], ["LIV", 2019, "KC", 31, "SF", 20, "Patrick Mahomes"],
  ["LV", 2020, "TB", 31, "KC", 9, "Tom Brady"], ["LVI", 2021, "LAR", 23, "CIN", 20, "Cooper Kupp"],
  ["LVII", 2022, "KC", 38, "PHI", 35, "Patrick Mahomes"], ["LVIII", 2023, "KC", 25, "SF", 22, "Patrick Mahomes"],
  ["LIX", 2024, "PHI", 40, "KC", 22, "Jalen Hurts"], ["LX", 2025, "SEA", 29, "NE", 13, "Kenneth Walker III"],
];

export const SUPER_BOWLS: SuperBowl[] = RAW.map(([n, season, winner, ws, loser, ls, mvp]) => ({ n, season, winner, ws, loser, ls, mvp }));

/** Próximo Super Bowl (LXI, temporada 2026): SoFi Stadium, 14 de febrero de 2027. */
export const NEXT_SUPER_BOWL = { n: "LXI", season: 2026, date: "2027-02-14T23:30:00Z", venue: "SoFi Stadium · Inglewood, California" };
