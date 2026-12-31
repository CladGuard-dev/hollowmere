-- When each new arrival got in, finished each step of the starter courtyard and left it, so staff can see where people give up.
CREATE TABLE IF NOT EXISTS "first_steps" (
	"character_id" integer NOT NULL REFERENCES "characters"("id") ON DELETE cascade,
	"mark" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "first_steps_pk" PRIMARY KEY("character_id","mark")
);
