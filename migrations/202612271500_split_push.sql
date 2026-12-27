CREATE TABLE split_push_subs (
  group_id  TEXT NOT NULL REFERENCES split_groups (id) ON DELETE CASCADE,
  endpoint  TEXT NOT NULL,
  PRIMARY KEY (group_id, endpoint)
);
