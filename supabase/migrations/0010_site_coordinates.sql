-- 0010 · WHERE THE FOUR SITES ACTUALLY ARE
--
-- Every distance and drive time in the driver app has been a dash because no
-- site carried a position. These are LANDMARK CENTROIDS, not surveyed stand
-- positions: each one is the published point for the landmark the site is
-- named after, good to a few hundred metres, which is the right accuracy for
-- "2.4 km away" and the wrong accuracy for "walk to bay 3". Replace each with
-- the real stand position when the site is commissioned — the console's
-- Settings · Sites is where that will happen.
--
--   ACC  Kotoka International Airport   geonames.org/2299288
--   MAL  Accra Mall                     en.wikipedia.org/wiki/Accra_Mall
--   RDG  West Ridge, Accra              en.wikipedia.org/wiki/West_Ridge,_Accra
--   TEM  Tema Motorway Interchange      en.wikipedia.org/wiki/Tema_Motorway_Interchange

update sites set lat = 5.60519,   lon = -0.16679   where code = 'ACC';
update sites set lat = 5.62217,   lon = -0.17331   where code = 'MAL';
update sites set lat = 5.559025,  lon = -0.20335   where code = 'RDG';
update sites set lat = 5.6855722, lon = -0.0146139 where code = 'TEM';

-- A site is either positioned or it is not. Half a coordinate would put a
-- charger on the equator, so the pair is enforced rather than trusted.
alter table sites drop constraint if exists sites_position_is_a_pair;
alter table sites add constraint sites_position_is_a_pair
  check ((lat is null) = (lon is null));

-- Ghana is the only country SPERO operates in, and the whole country sits in
-- one quadrant. A transposed pair or a dropped minus sign fails here rather
-- than showing a driver a charger in the Gulf of Guinea.
alter table sites drop constraint if exists sites_position_is_in_ghana;
alter table sites add constraint sites_position_is_in_ghana
  check (lat is null or (lat between 4.5 and 11.5 and lon between -3.5 and 1.5));
