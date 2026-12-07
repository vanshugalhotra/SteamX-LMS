# Workflow testing

Use the isolated test database and fixtures described in [testing](./testing.md). Swagger at
`/api/docs` documents endpoint fields; these workflows focus on multi-request behavior.

## Create, publish, submit, grade

1. As a delivery teacher, create a draft assignment with a due date and publish it.
2. As an enrolled student with current course access, read the assignment and submit work.
3. As the assigned teacher, read the submission and grade it using the assignment's grading mode.
4. As the student, confirm the grade is visible and the teacher-only review fields are not.

## Resubmit

1. Submit and grade an assignment with resubmission enabled.
2. Submit changed work.
3. Confirm the same submission row now contains the new work, the old grade is cleared, and any
   replaced files are queued for cleanup.
4. Repeat with resubmission disabled; identical retries do not change the submission, while changed
   work is rejected.

## Submit and download a file

1. Initialize an upload for a published file-upload item and upload to the returned short-lived URL.
2. Submit the pending key with the student's work.
3. Download the file as that student and as a teacher assigned to the delivery.
4. Try the same file ID as another student and as a teacher from another school; both must be hidden.
   Confirm responses expose file metadata, not storage keys.

## Review teacher progress

1. Create active enrollments and publish assignments in a delivery.
2. Submit and grade work for one student, leaving another with no submission.
3. Read the teacher's paginated progress list and one student's detail.
4. Check assignment counts and equal-weight average against the underlying submission records. A
   teacher outside the delivery must not read either response.
