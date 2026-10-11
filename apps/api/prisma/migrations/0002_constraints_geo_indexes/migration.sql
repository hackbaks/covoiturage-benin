-- Contraintes d'intégrité non exprimables en Prisma
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_seats_check"
  CHECK ("seatsTotal" > 0 AND "seatsAvailable" >= 0 AND "seatsAvailable" <= "seatsTotal");
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_detour_check" CHECK ("maxDetourMin" >= 0);
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_seats_check" CHECK ("seats" BETWEEN 1 AND 60);
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_seats_check" CHECK ("seats" > 0);
ALTER TABLE "Review" ADD CONSTRAINT "Review_rating_check" CHECK ("rating" BETWEEN 1 AND 5);
ALTER TABLE "Review" ADD CONSTRAINT "Review_not_self_check" CHECK ("authorId" <> "targetId");
ALTER TABLE "Block" ADD CONSTRAINT "Block_not_self_check" CHECK ("blockerId" <> "blockedId");

-- Index géographiques (recherche de proximité / matching)
CREATE INDEX "Trip_origin_gist" ON "Trip" USING GIST ("origin");
CREATE INDEX "Trip_destination_gist" ON "Trip" USING GIST ("destination");
CREATE INDEX "Trip_route_gist" ON "Trip" USING GIST ("route");
CREATE INDEX "TripWaypoint_point_gist" ON "TripWaypoint" USING GIST ("point");
CREATE INDEX "MeetingPoint_point_gist" ON "MeetingPoint" USING GIST ("point");
