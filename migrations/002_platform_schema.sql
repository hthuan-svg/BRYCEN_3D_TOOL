-- BRYCEN BPO 3D - Platform core schema (Track B, Step 1.1)
-- Version: 002
-- Adds projects/tasks/jobs/files/job_files, the standard 'user' role, and the
-- least-privilege runtime DB role 'app' with append-only audit_logs.

-- Ensure UUID helpers exist when this migration is applied to an empty database.
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Standard global role for regular platform users (no remapping of legacy rows).
INSERT INTO roles (name, description, permissions) VALUES
    ('user', 'Standard platform user', '{"read": ["scenes", "annotations", "ontology"], "write": [], "delete": []}')
ON CONFLICT (name) DO NOTHING;

-- Projects
CREATE TABLE projects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    dimension VARCHAR(16) NOT NULL CHECK (dimension IN ('2d', '3d')),
    annotation_type VARCHAR(16) CHECK (annotation_type IN ('bb', 'ss')),
    labels JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_projects_created_by ON projects(created_by);
CREATE INDEX idx_projects_dimension_annotation_type ON projects(dimension, annotation_type);

CREATE TRIGGER update_projects_updated_at BEFORE UPDATE ON projects
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Project membership (intentionally starts empty; assignments are added in G1)
CREATE TABLE project_members (
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_role VARCHAR(32) NOT NULL CHECK (project_role IN ('project_manager', 'annotator', 'reviewer', 'viewer')),
    permissions JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (project_id, user_id)
);

CREATE INDEX idx_project_members_user_id ON project_members(user_id);

-- Tasks
CREATE TABLE tasks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_tasks_project_created_at ON tasks(project_id, created_at);

CREATE TRIGGER update_tasks_updated_at BEFORE UPDATE ON tasks
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Jobs (G1: one scene per job, identified by scene_key)
CREATE TABLE jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE RESTRICT,
    name VARCHAR(255) NOT NULL,
    scene_key VARCHAR(255) NOT NULL,
    assignee_id UUID REFERENCES users(id) ON DELETE SET NULL,
    stage VARCHAR(32) NOT NULL DEFAULT 'annotation' CHECK (stage IN ('annotation', 'review', 'completed')),
    state VARCHAR(32) NOT NULL DEFAULT 'new' CHECK (state IN ('new', 'in_progress', 'blocked', 'completed')),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_jobs_task_id ON jobs(task_id);
CREATE INDEX idx_jobs_task_scene_key ON jobs(task_id, scene_key);
CREATE INDEX idx_jobs_assignee_state ON jobs(assignee_id, state);
CREATE INDEX idx_jobs_stage_state ON jobs(stage, state);
CREATE INDEX idx_jobs_created_at ON jobs(created_at);

CREATE TRIGGER update_jobs_updated_at BEFORE UPDATE ON jobs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Uploaded/imported files metadata
CREATE TABLE files (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
    original_name VARCHAR(512) NOT NULL,
    storage_key VARCHAR(512) NOT NULL UNIQUE,
    size BIGINT NOT NULL CHECK (size >= 0),
    mime VARCHAR(128),
    sha256 CHAR(64) CHECK (sha256 IS NULL OR sha256 ~ '^[0-9a-f]{64}$'),
    kind VARCHAR(32) CHECK (kind IN ('pcd', 'bin', 'image', 'annotation', 'zip', 'other')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_files_project_id ON files(project_id);
CREATE INDEX idx_files_uploaded_by ON files(uploaded_by);
CREATE INDEX idx_files_sha256 ON files(sha256);
CREATE INDEX idx_files_kind ON files(kind);

-- Job <-> file association with frame-aware scene key
CREATE TABLE job_files (
    job_id UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    file_id UUID NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    role VARCHAR(32) NOT NULL CHECK (role IN ('point_cloud', 'image', 'annotation', 'review', 'other')),
    scene_key VARCHAR(255) NOT NULL,
    frame_no INTEGER CHECK (frame_no IS NULL OR frame_no >= 0),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (job_id, file_id, role)
);

CREATE INDEX idx_job_files_file_id ON job_files(file_id);
CREATE INDEX idx_job_files_job_scene_frame_role ON job_files(job_id, scene_key, frame_no, role);

-- Runtime DB role: login, no superuser/createdb/createrole/bypassrls.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app') THEN
        CREATE ROLE app LOGIN;
    ELSE
        ALTER ROLE app WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
    END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO app;

-- Runtime CRUD needed for Track B and the legacy auth surface (roles/users/sessions).
GRANT SELECT, INSERT, UPDATE, DELETE ON
    roles,
    users,
    user_sessions,
    projects,
    project_members,
    tasks,
    jobs,
    files,
    job_files
TO app;

-- audit_logs is append-only for the runtime role (no UPDATE/DELETE/TRUNCATE)
-- and protected by a trigger even for schema owners.
REVOKE ALL ON audit_logs FROM app;
GRANT SELECT, INSERT ON audit_logs TO app;

CREATE OR REPLACE FUNCTION prevent_audit_logs_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'audit_logs is append-only: % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_no_update_delete
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_logs_mutation();

CREATE TRIGGER audit_logs_no_truncate
    BEFORE TRUNCATE ON audit_logs
    FOR EACH STATEMENT EXECUTE FUNCTION prevent_audit_logs_mutation();
