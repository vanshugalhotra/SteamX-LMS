# SteamX LMS: Bewares

Things to know before you make a change. Read the "Most important" list for your role first. Use the rest
when you need it.

[Effects of common actions](#effects-of-common-actions) · [Admin](#admin) · [Teacher](#teacher) ·
[Student](#student) · [Open questions](#open-questions-for-the-client)

A **delivery** is one school's run of one course in one academic year.

## Effects of common actions

| Action                         | What happens                                                                                           | How to reverse it                               |
| ------------------------------ | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| Archive a lesson               | Students who have it keep it. Teachers can no longer see it in their list, release it or unrelease it. | Publish it again                                |
| Archive a module               | The same, for every published lesson in it.                                                            | Publish the module, then each lesson            |
| Archive a course               | The same, for the whole course. Schools also can't renew it or start new deliveries.                   | Publish the course, then each module and lesson |
| Make a lesson "Teachers only"  | Students in every school lose it at once.                                                              | Change it back                                  |
| Unrelease a lesson             | Students lose the lesson and its assignments, including submitted work and grades.                     | Release it again, unless it is archived         |
| Unpublish an assignment        | Students lose the assignment, their work and their grade.                                              | Publish it again                                |
| Resubmit an assignment         | The old work, grade and feedback are deleted.                                                          | Not possible                                    |
| Remove a student from delivery | The student loses the course. Their work is kept.                                                      | Enroll them again                               |
| Deactivate a delivery          | Students lose the course. Teachers can view it but not change it.                                      | Activate it again                               |
| Subscription ends              | Students lose lessons, work and grades. Teachers can view, but not grade, edit, release or open files. | Renew it                                        |

Except for resubmission, these actions only hide work. They don't delete it.

---

# Admin

## Most important

1. Don't archive a course while schools are using it. To stop offering it, don't create new subscriptions.
2. Check the audience of every new lesson. The default is Students, so change it for answer keys.
3. To hide a lesson, ask teachers to unrelease it before you archive it. Archiving alone doesn't hide it.
4. Saving a lesson or replacing a file changes it in every school at once. No older version is kept.
5. Renew subscriptions before they end.

## Cannot be changed later

| Record           | Fixed after creation            | If it is wrong                              |
| ---------------- | ------------------------------- | ------------------------------------------- |
| School           | School code                     | Create a new school                         |
| Class            | School                          | Delete it while empty and create it again   |
| Teacher, student | School, role                    | Create a new account, deactivate the old    |
| Module           | Course                          | Create a new one, delete or archive the old |
| Lesson           | Module                          | Create a new one, delete or archive the old |
| Asset            | File type                       | Upload a new asset                          |
| Subscription     | School, course, start date      | Revoke it and create a new one              |
| Delivery         | School, course, academic year   | Deactivate it and create a new one          |
| Assignment       | Course, linked module or lesson | Archive it and create a new one             |

Published content and active assignments can't go back to Draft.

## Deleting

Only unused records can be deleted, and a delete can't be undone.

| Record     | Can't be deleted if it has                               | Do this instead                  |
| ---------- | -------------------------------------------------------- | -------------------------------- |
| School     | Users, subscriptions or deliveries                       | Set it to Inactive               |
| Class      | Students, including inactive ones                        | Move the students first          |
| User       | Any activity                                             | Set them to Inactive             |
| Course     | Modules, subscriptions, deliveries or assignments        | Archive it                       |
| Module     | Lessons or assignments                                   | Remove them first, or archive it |
| Lesson     | Content, releases, taught marks, progress or assignments | Clear its content, or archive it |
| Assignment | Copies made by teachers                                  | Archive it                       |
| Delivery   | Assignments or students, even removed ones               | Deactivate it                    |

- "Permanently delete school data" removes all of a school's users, work and grades.
- If a school delete shows an error, check whether the school is still listed before you try again.
- Avoid test records. Once used, they can't be deleted.

## General

- If two admins edit the same record, the last save wins. The Audit log page shows who changed what,
  but nothing can be restored from it, and it does not keep old lesson content.
- The system sends no emails. Share passwords and SteamX IDs yourself.
- Duplicate names are allowed. Search before you create something.

## Schools and classes

- Setting a school to Inactive blocks all its users at once. Its subscription dates keep running.
- Create classes before you add students.
- Use one naming style. "Grade 8" and "8" become two classes.
- The school report counts lessons teachers marked as taught, on the day they marked them. A lesson nobody marked shows as not taught, and a mark made late falls in the later period.

## Users and passwords

- Check the spelling of a name before saving. It creates the SteamX ID, which doesn't change with the name.
- Duplicate accounts can't be merged.
- A new password is shown once. Print or copy it before you close the window.
- Resetting a password or renaming a SteamX ID stops the old one at once. Check the SteamX ID first.
- A new student has no courses until you add them to a delivery. Changing their class doesn't change this.
- Before you deactivate a teacher, add a replacement to their deliveries.
- To block someone, set them to Inactive and reset their password.
- Keep at least two active admins.

## Courses and lessons

- Publish in order: course, module, lesson.
- If an archived lesson must be hidden, publish it again, ask teachers to unrelease it, then archive it.
- "Teachers only" is refused while a published assignment is linked to the lesson. To hide the lesson
  quickly, keep a copy of its content, then clear the lesson and save.
- Changing a lesson back to Students shows it at once wherever it was released before.
- The lesson editor has no autosave. Only one person should edit a lesson at a time.
- A copied lesson starts as a draft and uses the same files. Replacing a file changes it in both lessons.
- A lesson can have up to 100 blocks. Checklist ticks are not saved for students.

## Assets

- Check where a file is used before you replace it, and keep your own copy of the old file.
- Archiving a file doesn't remove it from lessons.
- Keep the page open until an upload finishes. Videos can take up to 2 hours to process.
- Give files specific titles, because titles can repeat.

| Type  | Formats        | Maximum size |
| ----- | -------------- | ------------ |
| Image | JPG, PNG, WebP | 10 MB        |
| PDF   | PDF            | 50 MB        |
| Video | MP4            | 1 GB         |

PowerPoint is not supported. Save it as a PDF.

## Subscriptions and deliveries

- Set up in this order: publish the course, then add the subscription, delivery, teachers and students.
- Renewing keeps everything. Don't create a new delivery. Check the start date, which may be in the past.
- Revoking is not a pause. Access ends at once, and a subscription that starts today or later is deleted.
- Moving the end date earlier can end access at once.
- At the delivery limit, that school can't start more deliveries of the course.
- When you add many students, one failure means none are added.
- When you change teachers, add the new one before you remove the old one.

## Assignments

- Check everything before you activate an assignment. Later edits don't reach copies teachers already made.
- Mark the correct answer for every multiple-choice question. None is selected by default.
- Multiple-choice questions can't be mixed with other types or have a rubric.
- File questions allow 1 file of 10 MB by default. The maximum is 5 files of 25 MB each.
- Save your changes before you archive an assignment.

## Dashboard

- Lists show up to 20 items and leave out inactive schools. Check expiry dates in Subscriptions.
- Files waiting in Storage cleanup are normal. Contact the technical team only if the page asks you to.

---

# Teacher

## Most important

1. Turn off resubmission before you start grading. A resubmission deletes the old work, grade and feedback.
2. For a quiz that counts, turn off resubmission before the due date. After it, students see which answers were
   wrong and could submit again.
3. Unreleasing a lesson hides its assignments, including submitted work and grades.
4. Check questions, correct answers and the due date before you publish.
5. Finish grading before the subscription ends.

## Cannot be changed later

| Item                            | Fixed                               | If it is wrong                    |
| ------------------------------- | ----------------------------------- | --------------------------------- |
| Assignment                      | Linked module or lesson             | Delete it and create it again     |
| Assignment made from a template | Questions                           | Create your own assignment        |
| Assignment with a submission    | Questions, rubric. Can't be deleted | Unpublish it and create a new one |
| Student account                 | Name, class, SteamX ID              | Ask the SteamX admin              |

## General

- If a delivery is missing, ask the SteamX admin to add you.
- Nothing saves automatically. Use "Save as draft" for unfinished assignments. Grades have no draft.
- If two teachers share a delivery, agree who grades what. The last save wins.
- The system sends no emails. Tell students about new work and date changes.
- If you forget your password, ask the SteamX admin.

## Lessons

- Students see only what you release. "Release module" doesn't include lessons added later.
- If a lesson is missing from your list, the admin may have archived it. Students who had it can still open it.
- Check due dates before you release a lesson late. Students may be overdue at once.
- Lesson content can change. Look through it before class.
- "Taught" is a note for teachers. It doesn't release the lesson or change student progress, and students don't see it.
- Teachers of the same delivery share the "Taught" marks. The date is the day it was marked, not one you choose.

## Students

- Search before you create a student. Duplicate accounts can't be merged.
- If a student exists but isn't enrolled, enroll them. Don't create them again.
- A new password is shown once. Print or copy it before you close the window.
- Students who join late may see older work as overdue. This doesn't lower their average.

## Assignments

- An assignment linked to a lesson appears when that lesson is released. One linked to a module appears when any
  of its lessons is released. With no link, it appears when you publish it.
- You can't publish an assignment linked to a "Teachers only" lesson.
- To correct questions after publishing, unpublish, edit and publish again. This works only before the first
  submission.
- A template can be copied once per delivery. Read its questions first, then set the due date and resubmission.
- Mark the correct answer for every multiple-choice question. None is selected by default.
- Multiple-choice questions can't be mixed with other types or have a rubric.
- File questions allow 1 file of 10 MB by default. The maximum is 5 files of 25 MB each.
- Edits to a published assignment are live as soon as you save.
- A due date in the past is accepted, and all work is then marked Late.
- Moving the due date doesn't remove Late marks already given.
- Resubmission applies to the whole class. You can't turn it on for one student.

## Grading

- Students see your grade as soon as you save it. Grading again replaces the old grade.
- Multiple-choice work is graded automatically and can't be changed. Students see results after the due date.
- Late work is always accepted and marked Late.
- The average counts graded work only. One assignment graded at 95% gives a 95% average, even if nine are missing.
- Your average may differ from the student's until quiz results open.
- Your averages keep a grade after you unrelease its lesson or unpublish its assignment. The student no longer
  sees it, so their average can differ.
- A printed report card leaves out quiz scores until the due date. The Grades tab and the other two printouts
  show them, so don't share those with students.

---

# Student

## Most important

1. Submit before you close the tab or log out. Unsent files are not kept.
2. You usually get one try.
3. If you can resubmit, it deletes your old answers, grade and feedback.

## Account

- If you forget your password or SteamX ID, or your name or class is wrong, ask your teacher.
- Never share your password. Log out on shared computers.
- If you see "Too many requests", wait one minute.

## Lessons

- You see only the lessons your teacher has released.
- "Mark as complete" can't be undone. Checklist ticks are not saved.
- Your name and SteamX ID appear on PDFs and videos. Don't share them.
- If a course says "Access ended", or a lesson or assignment is missing, ask your teacher. Your work is kept.

## Assignments and grades

- Answer every question. You can't submit with one empty.
- Upload only the file types the question lists: PDF, JPG, PNG, WebP or PowerPoint (.pptx). Save Word files as PDF.
- Wait until you see "Submitted" with the date and time.
- Work sent after the due date is marked Late. If you joined late, ask your teacher which older work to do.
- When you resubmit, add all your files again. Give a changed file a new name.
- Multiple-choice results appear after the due date.

---

# Open questions for the client

| Question                                                 | How it works today                               |
| -------------------------------------------------------- | ------------------------------------------------ |
| Can students resubmit after the teacher has graded?      | Yes, if resubmission is on. The grade is deleted |
| Can students resubmit a quiz after they see the results? | Yes, if resubmission is on. It is marked Late    |
| Does a later due date remove a Late mark?                | No                                               |
| Can students undo "Mark as complete"?                    | No                                               |
| Can admins archive a course that schools are using?      | Yes, with a warning                              |
| Does unreleasing a lesson hide submitted work?           | Yes, until it is released again                  |
