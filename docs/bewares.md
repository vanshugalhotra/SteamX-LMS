# SteamX LMS: Bewares

Read **General** for your role, then the page you are working on.

[Admin](#admin) · [Teacher](#teacher) · [Student](#student)

> 🔒 **Can't change later:** check it before you save.
>
> ⚠️ **Can't undo:** think before you click.

**Delivery** = one school's run of one course in one academic year.

---

# Admin

## General

| Record              | 🔒 Can't change later           | If it is wrong                    |
| ------------------- | ------------------------------- | --------------------------------- |
| School              | School code                     | Create a new school               |
| Class               | School                          | Delete while empty, create again  |
| Teacher, student    | School, role                    | Create new, set old to Inactive   |
| Module              | Course                          | Create new, delete or archive old |
| Lesson              | Module                          | Create new, delete or archive old |
| Asset               | Type (image, PDF, video)        | Upload a new asset                |
| Subscription        | School, course, start date      | Revoke, create new                |
| Delivery            | School, course, academic year   | Deactivate, create new            |
| Assignment template | Course, linked module or lesson | Archive, create new               |

- **Delete works only on unused records.** There is no undo. If delete is refused:

| Record           | Refused when it has                                   | Do this instead                    |
| ---------------- | ----------------------------------------------------- | ---------------------------------- |
| Course           | Modules, subscriptions, deliveries or templates       | Archive                            |
| Module           | Lessons, assignments or templates                     | Remove them first, or archive      |
| Lesson           | Content, releases, progress, assignments or templates | Clear and save content, or archive |
| Template         | Copies made by teachers                               | Archive                            |
| Delivery         | Assignments or students, even removed ones            | Deactivate                         |
| Teacher, student | Any activity history                                  | Set to Inactive                    |
| School           | Users, subscriptions or deliveries                    | Set to Inactive                    |

- **Don't create test records.** Once used, they can't be deleted.
- **Duplicate names are allowed.** Only new teachers, students and courses show a warning. Search first and use clear names.
- **Two admins editing the same record:** the last save wins.
- **No history** of who changed what.
- **No emails are sent.** Share passwords and new SteamX IDs yourself.

## Schools

> 🔒 **Can't change later:** school code. It starts every SteamX ID in the school.
>
> ⚠️ **Can't undo:** "Permanently delete school data" removes all users, work and grades.

- **"Delete unused school"** is for a school added by mistake. It never removes users or work.
- **Inactive** blocks all the school's users at once. Subscription dates keep running.
- **Error during a delete?** Check if the school is still listed before you retry.

## Classes

> 🔒 **Can't change later:** school.

- Create classes **before** adding students.
- Use one naming style. "Grade 8" and "8" become two classes.
- Delete works only when the class has no students, including inactive ones.

## Teachers and Students

> 🔒 **Can't change later:** school and role.

- **Check the name's spelling.** It creates the SteamX ID, and fixing the name won't fix the ID.
- **Search before adding.** Duplicates can't be merged. Only unused ones can be deleted.
- **The password slip shows once.** Print or copy it before closing.
- **Renaming a SteamX ID** stops the old one at once. Tell the person.
- **A new student has no courses** until you add them to a delivery.
- **Changing a student's class** doesn't change their deliveries.
- **Teacher set to Inactive?** Add a replacement to each of their deliveries.
- **Blocking someone?** Set them to Inactive **and** reset their password.

## Admins

- Keep at least **two active admins**.
- Admins with past work can't be deleted. Set them to Inactive.

## Credential Resets

> ⚠️ **Can't undo:** the old password stops working at once.

- Check the **SteamX ID**, not just the name.
- The new password shows once.

## Courses & Lessons

> 🔒 **Can't change later:** a module's course, a lesson's module. Published content can't return to Draft.

- **Every change affects all schools at once.**
- **Publish each level:** course, then module, then lesson.
- **Archiving a course or module archives everything published inside.** You must publish each item again by hand.
- **Archiving a lesson doesn't hide it** from students who have it. Ask teachers to unrelease it first.
- **Changing Audience back to Students** shows the lesson at once in deliveries that had released it.
- **Check Audience on every new lesson.** It starts as Students, so change it for answer keys.

## Lesson editor

> ⚠️ **Can't undo:** saving replaces the whole lesson. No older versions are kept.

- **Save goes live immediately** in all schools that released the lesson.
- **No autosave.**
- **One person per lesson.** On a conflict, copy your text before you reload.
- **Can't find a file?** It may still be processing or be archived. Search by title.
- **Checklist ticks are not saved** for students.
- Limit: 100 blocks per lesson.

## Asset Library

> 🔒 **Can't change later:** file type. A PDF can only be replaced by a PDF.
>
> ⚠️ **Can't undo:** replacing or deleting a file. Keep your own copy.

- **Titles can repeat.** Use specific ones: "Grade 8 Robotics – Sensors", not "Diagram".
- **Replacing a file changes it in every lesson and every school.** Check where it is used first.
- **Archiving** doesn't remove it from lessons.
- **Keep the page open** until the upload finishes.
- **Videos** can take up to 2 hours to process.

| Type  | Formats        | Max size |
| ----- | -------------- | -------- |
| Image | JPG, PNG, WebP | 10 MB    |
| PDF   | PDF            | 50 MB    |
| Video | MP4            | 1 GB     |

PowerPoint is not supported. Save it as PDF.

## Subscriptions

> 🔒 **Can't change later:** school, course and start date.
>
> ⚠️ **Revoke is not a pause:** access ends at once. If it starts today or later, it is deleted.

- **Renew before the end date.** After it, students lose the course and teachers can't grade.
- **Renewing keeps everything.** Don't create a new delivery.
- **Renewing an old subscription?** Check the start date. It may be in the past.
- **An earlier end date** can cut access immediately.
- **Delivery limit reached** = no new deliveries for that school and course.

## Deliveries

> 🔒 **Can't change later:** school, course and academic year. Only the name can change.

- **Order:** publish course → subscription → delivery → teachers → students → teacher releases lessons.
- **Deactivating** removes student access at once. Work is kept.
- **Adding many students:** if one fails, none are added.
- **Removed a student by mistake?** Enroll them again. Their work comes back.
- **Changing teachers?** Add the new one before removing the old one.

## Assignments (templates)

> 🔒 **Can't change later:** course, and linked module or lesson. Active templates can't return to Draft.

- **Check everything before activating.** Later edits don't reach copies teachers already made.
- **Check the correct answers.** None is marked until you choose one.
- **Multiple-choice** can't be mixed with other question types or have a rubric.
- **Check the file limit.** It starts at 1 file of 10 MB (max 5 files, 25 MB each).
- **Save before archiving.** Unsaved changes are lost.

## Dashboard

- Lists show up to 20 items and skip inactive schools. Check expiry dates in Subscriptions.
- **Storage cleanup** is always shown. Files waiting is normal. If it says to tell the technical team,
  deleted files have waited over a day.

---

# Teacher

## General

| Item               | 🔒 Can't change later                             | If it is wrong           |
| ------------------ | ------------------------------------------------- | ------------------------ |
| Assignment         | Linked module or lesson                           | Delete and create again  |
| ... once submitted | Same, plus questions and rubric. Can't be deleted | Unpublish and create new |
| Student account    | Name, class, SteamX ID                            | Ask the SteamX admin     |

- **Delivery missing?** Ask the SteamX admin to add you.
- **Finish grading before the subscription ends.** After it you can't grade, edit or open files.
- **Two teachers on one delivery:** the last save wins. Agree who grades what.
- **Nothing is saved automatically.** Use "Save as draft" for unfinished assignments. Grades have no draft.
- **No emails are sent.** Tell students about new work and date changes.
- **Forgot your password?** Ask the SteamX admin.

## Releasing lessons

- **Students see only what you release.**
- **"Release module" covers only lessons ready now.** Release later additions yourself.
- **Unreleasing** also hides the lesson's assignments and grades.
- **Lesson content can change.** Look through it before class.

## Students

> 🔒 **Can't change later:** student name, class and SteamX ID. Only the SteamX admin can.

- **Search before creating.** Duplicates can't be merged, and only the SteamX admin can delete an unused one.
- **The password slip shows once.** Print or copy it before closing.
- **Created but not enrolled?** Search and enroll. Don't create again.
- **Removing a student** hides the course but keeps their work. Enroll again to restore it.

## Creating an assignment

> 🔒 **Can't change later:** linked module or lesson. Questions and rubric lock once a student submits.

- **Check the correct answers.** None is marked until you choose one.
- **Multiple-choice** can't be mixed with other question types or have a rubric.
- **Check the file limit.** It starts at 1 file of 10 MB (max 5 files, 25 MB each).
- **Questions or rubric wrong after publishing?** Unpublish, edit, then publish again. Only works before the first submission.
- **Don't link to a teacher-only lesson.** You won't be able to publish.

| Linked to | Students see it when                  |
| --------- | ------------------------------------- |
| Lesson    | The lesson is released                |
| Module    | At least one lesson in it is released |
| Nothing   | You publish it                        |

## Using a template

> 🔒 **Can't change later:** questions and rubric.

- **Read the questions before copying.** They show when you pick the template.
- **One copy per delivery.**
- **Set the due date** and check the resubmission setting.

## Publishing

- **Check the due date.** Past dates are accepted, and everyone is then marked late.
- **Changing the due date** doesn't change late marks on work already submitted.
- **Edits go live as soon as you save.**
- **Unpublishing** hides the assignment and its grades from students.

## Resubmission

> ⚠️ **Can't undo:** a resubmission replaces the old work and clears your grade and feedback.

- **Turn it off before you start grading.**
- **Quiz that counts?** Turn it off before the due date. Students see wrong answers after it.
- **When it is off,** each student gets one try.

## Grading

> ⚠️ **Can't undo:** grading again replaces the old grade.

- **Students see grades as soon as you save.**
- **Multiple-choice** is graded automatically and can't be changed.
- **Multiple-choice results** open after the due date.
- **Late work is always accepted** and marked Late.

---

# Student

## General

- **Forgot your password or SteamX ID?** Ask your teacher.
- **Change your password** from the menu at the top right. Your SteamX ID is there too.
- **Never share your password.**
- **Log out on shared computers.**
- **"Too many requests"?** Wait one minute.
- **Wrong name or class?** Tell your teacher.

## Courses and lessons

> ⚠️ **Can't undo:** "Mark as complete".

- You see only lessons your teacher has released.
- Checklist ticks are not saved.
- Your name and SteamX ID appear on PDFs and videos. Don't share them.
- If a course says "Access ended", ask your teacher. Your work is kept.

## Assignments

> ⚠️ **Can't undo:** submitting. You usually get one try.

- **Your answers are kept only in this browser tab, and files are not.** Submit before you close the tab or log out.
- **Answer every question.** You can't submit with one empty.
- **Files:** PDF, JPG, PNG or WebP only. Save Word and PowerPoint as PDF.
- **Wait for "Submitted" with the date and time** at the top before you close the page.
- **After the due date,** your work is marked Late.
- **Resubmitting replaces everything** and removes your grade. Add all files again.
- **Changed a file?** Give it a new name.

## Grades

- Multiple-choice scores appear after the due date.
- Grade missing? You resubmitted, or your teacher hid the work. Ask your teacher.
