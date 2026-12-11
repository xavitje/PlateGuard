-- The picture on someone's profile button: an emoji or a small square image as a data URL. Null: their initials.
ALTER TABLE "app_user" ADD COLUMN "avatar" TEXT;
