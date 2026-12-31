import { ForbiddenException, INestApplication, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UserType, type Prisma } from '../../src/generated/prisma/client.js';
import type { AuthContext } from '../../src/auth/types/auth-context.js';
import { AppModule } from '../../src/app.module.js';
import { DeliveryAccessService } from '../../src/access/delivery-access.service.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTestSchool, createTestTeacher } from '../support/factories/fixtures.js';
import { withRollback } from '../support/setup/with-rollback.js';

describe('Delivery access loader (database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  // The loader runs against the rollback transaction so fixtures never persist.
  const loaderFor = (tx: Prisma.TransactionClient) =>
    new DeliveryAccessService(tx as unknown as PrismaService);

  it('rejects students with 403 before any lookup', async () => {
    await withRollback(prisma, async (tx) => {
      const { schoolId, deliveryId } = await createDelivery(tx);

      await expect(
        loaderFor(tx).load(actor(UserType.STUDENT, 'student-id', schoolId), deliveryId),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  it('loads a delivery for a teacher with an active delivery assignment', async () => {
    await withRollback(prisma, async (tx) => {
      const { schoolId, courseId, deliveryId, teacherId } = await createDelivery(tx);
      await tx.deliveryTeacher.create({ data: { schoolId, deliveryId, teacherId } });

      await expect(
        loaderFor(tx).load(actor(UserType.SCHOOL_STAFF, teacherId, schoolId), deliveryId),
      ).resolves.toMatchObject({ id: deliveryId, schoolId, courseId, status: 'ACTIVE' });
    });
  });

  it('hides the delivery with 404 once the teacher assignment is removed', async () => {
    await withRollback(prisma, async (tx) => {
      const { schoolId, deliveryId, teacherId } = await createDelivery(tx);
      await tx.deliveryTeacher.create({
        data: { schoolId, deliveryId, teacherId, removedAt: new Date() },
      });

      await expect(
        loaderFor(tx).load(actor(UserType.SCHOOL_STAFF, teacherId, schoolId), deliveryId),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  it('hides a foreign-school delivery with 404', async () => {
    await withRollback(prisma, async (tx) => {
      const { deliveryId, teacherId } = await createDelivery(tx);
      const otherSchool = await createTestSchool(tx, 'Delivery access other school');

      await expect(
        loaderFor(tx).load(actor(UserType.SCHOOL_STAFF, teacherId, otherSchool.id), deliveryId),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});

/** Creates an ACTIVE delivery under a current subscription, plus an unassigned teacher. */
async function createDelivery(tx: Prisma.TransactionClient) {
  const school = await createTestSchool(tx, 'Delivery access school');
  const teacher = await createTestTeacher(tx, school.id, 'unused-hash');
  const course = await tx.course.create({
    data: { title: `Delivery access ${school.id}`, status: 'ACTIVE' },
    select: { id: true },
  });
  await tx.$executeRaw`
    INSERT INTO subscriptions (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
    VALUES (gen_random_uuid(), ${school.id}::uuid, ${course.id}::uuid,
            business_today(), business_today(), 1, now())
  `;
  const delivery = await tx.delivery.create({
    data: {
      schoolId: school.id,
      courseId: course.id,
      label: 'Access group',
      academicYear: '2026-27',
      status: 'ACTIVE',
    },
    select: { id: true },
  });
  return {
    schoolId: school.id,
    courseId: course.id,
    deliveryId: delivery.id,
    teacherId: teacher.id,
  };
}

function actor(userType: UserType, userId: string, schoolId: string | null): AuthContext {
  return {
    userId,
    steamxId: 'TST-ACCESS',
    name: 'Access test actor',
    roleKey: 'test',
    userType,
    schoolId,
    mustChangePassword: false,
  };
}
