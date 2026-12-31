-- ── Roles ────────────────────────────────────────────────
INSERT INTO roles (key, name, user_type)
VALUES
  ('admin',   'Admin',   'PLATFORM_STAFF'),
  ('teacher', 'Teacher', 'SCHOOL_STAFF'),
  ('student', 'Student', 'STUDENT')
ON CONFLICT (key) DO UPDATE
SET name      = EXCLUDED.name,
    user_type = EXCLUDED.user_type;

-- ── Permissions ─────────────────────────────────────────
INSERT INTO permissions (key, description)
VALUES
  -- Assets
  ('asset.read',             'Read asset file state'),
  ('asset.write',            'Create assets and upload asset files'),
  -- Assignment templates
  ('assignment.manage',          'Create and manage assignments for deliveries'),
  ('assignment.template.manage', 'Create and manage assignment templates'),
  ('assignment.template.read',   'View assignment templates'),
  -- Audit logs
  ('audit.read',             'View the audit log'),
  -- Class sections
  ('classsection.manage',    'Create, update, and delete class sections'),
  ('classsection.read',      'View class sections'),
  -- Curriculum
  ('curriculum.read',        'View global curriculum content'),
  ('curriculum.write',       'Create and manage global curriculum content'),
  -- Deliveries
  ('delivery.manage',        'Create deliveries and change delivery status'),
  ('delivery.read',          'View deliveries'),
  ('dashboard.admin',        'View the admin dashboard summary'),
  ('dashboard.student',      'View the student dashboard'),
  ('dashboard.teacher',      'View the teacher dashboard'),
  ('enrollment.manage',      'Enroll students and manage delivery enrollments'),
  ('learning.read',          'Read assigned learning deliveries and lessons'),
  ('lesson.complete',        'Complete released student lessons'),
  ('submission.submit',      'Submit and resubmit assignment answers'),
  ('submission.grade',       'Review and grade assignment submissions'),
  ('release.manage',         'Release and un-release lessons for deliveries'),
  -- Schools
  ('school.manage',          'Create and manage schools'),
  ('school.purge',           'Permanently purge inactive schools'),
  ('school.read',            'View schools'),
  -- Subscriptions
  ('subscription.manage',    'Grant and manage school course subscriptions'),
  -- Users
  ('user.manage.admin',      'Create and manage platform admin users'),
  ('user.create.student',    'Create student users'),
  ('user.create.teacher',    'Create teacher users'),
  ('user.deactivate',        'Change school user status'),
  ('user.password.reset',    'Reset a user password'),
  ('user.read',              'View users within the actor''s scope'),
  ('user.steamx-id.update',  'Rename a user SteamX ID'),
  ('user.update',            'Update school user details')
ON CONFLICT (key) DO UPDATE
SET description = EXCLUDED.description;

-- ── Admin permissions ────────────────────────────────────
INSERT INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
CROSS JOIN permissions
WHERE roles.key = 'admin'
  AND permissions.key IN (
    'asset.read',
    'asset.write',
    'assignment.template.manage',
    'assignment.template.read',
    'audit.read',
    'classsection.manage',
    'classsection.read',
    'curriculum.read',
    'curriculum.write',
    'delivery.manage',
    'delivery.read',
    'dashboard.admin',
    'enrollment.manage',
    'release.manage',
    'school.manage',
    'school.purge',
    'school.read',
    'subscription.manage',
    'user.manage.admin',
    'user.create.student',
    'user.create.teacher',
    'user.deactivate',
    'user.password.reset',
    'user.read',
    'user.steamx-id.update',
    'user.update'
  )
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- ── Teacher permissions ──────────────────────────────────
INSERT INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
CROSS JOIN permissions
WHERE roles.key = 'teacher'
  AND permissions.key IN (
    'assignment.manage',
    'assignment.template.read',
    'classsection.read',
    'dashboard.teacher',
    'delivery.read',
    'enrollment.manage',
    'learning.read',
    'release.manage',
    'submission.grade',
    'user.create.student',
    'user.password.reset'
  )
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- ── Student permissions ─────────────────────────────────
INSERT INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
CROSS JOIN permissions
WHERE roles.key = 'student'
  AND permissions.key IN (
    'dashboard.student',
    'learning.read',
    'lesson.complete',
    'submission.submit'
  )
ON CONFLICT (role_id, permission_id) DO NOTHING;
