import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ContentStatus, DeliveryStatus, SchoolStatus } from '../../src/generated/prisma/client.js';
import { AppModule } from '../../src/app.module.js';
import { DeliveryEntitlementService } from '../../src/entitlement/delivery-entitlement.service.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTestSchool } from '../support/factories/fixtures.js';

describe('Delivery entitlement (database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let entitlement: DeliveryEntitlementService;
  let schoolId: string;
  let activeCourseId: string;
  let draftCourseId: string;
  let unsubscribedCourseId: string;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    entitlement = app.get(DeliveryEntitlementService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    const created = await prisma.$transaction(async (tx) => {
      const school = await createTestSchool(tx, 'Delivery entitlement school');
      const [active, draft, unsubscribed] = await Promise.all(
        [ContentStatus.ACTIVE, ContentStatus.DRAFT, ContentStatus.ACTIVE].map((status, index) =>
          tx.course.create({
            data: { title: `Delivery entitlement ${index} ${school.id}`, status },
            select: { id: true },
          }),
        ),
      );
      return { school, active: active!, draft: draft!, unsubscribed: unsubscribed! };
    });
    schoolId = created.school.id;
    activeCourseId = created.active.id;
    draftCourseId = created.draft.id;
    unsubscribedCourseId = created.unsubscribed.id;
    // One current term with room for exactly one ACTIVE delivery.
    await prisma.$executeRaw`
      INSERT INTO subscriptions
        (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
      VALUES
        (gen_random_uuid(), ${schoolId}::uuid, ${activeCourseId}::uuid,
         business_today() - 1, business_today() + 30, 1, now())
    `;
  });

  afterEach(async () => {
    await prisma.delivery.deleteMany({ where: { schoolId } });
    await prisma.subscription.deleteMany({ where: { schoolId } });
    await prisma.course.deleteMany({
      where: { id: { in: [activeCourseId, draftCourseId, unsubscribedCourseId] } },
    });
    await prisma.school.deleteMany({ where: { id: schoolId } });
  });

  function createDelivery(courseId: string, academicYear: string) {
    return prisma.delivery.create({
      data: { schoolId, courseId, label: 'Entitlement', academicYear },
      select: { id: true, status: true, schoolId: true, courseId: true },
    });
  }

  async function deactivateSchool(): Promise<void> {
    await prisma.school.update({
      where: { id: schoolId },
      data: { status: SchoolStatus.INACTIVE },
    });
  }

  describe('getActivationBlocker', () => {
    it('allows an ACTIVE school and course with a current term and room under the cap', async () => {
      await expect(entitlement.getActivationBlocker(schoolId, activeCourseId)).resolves.toBeNull();
    });

    it('reports SCHOOL_INACTIVE first, even when the course is also not ACTIVE', async () => {
      await deactivateSchool();
      await expect(entitlement.getActivationBlocker(schoolId, activeCourseId)).resolves.toEqual({
        reason: 'SCHOOL_INACTIVE',
      });
      await expect(entitlement.getActivationBlocker(schoolId, draftCourseId)).resolves.toEqual({
        reason: 'SCHOOL_INACTIVE',
      });
    });

    it('reports COURSE_NOT_ACTIVE before course access', async () => {
      // The draft course also has no subscription, so access would fail too.
      await expect(entitlement.getActivationBlocker(schoolId, draftCourseId)).resolves.toEqual({
        reason: 'COURSE_NOT_ACTIVE',
      });
    });

    it('reports COURSE_NOT_ACCESSIBLE without a current term', async () => {
      await expect(
        entitlement.getActivationBlocker(schoolId, unsubscribedCourseId),
      ).resolves.toEqual({ reason: 'COURSE_NOT_ACCESSIBLE' });
    });

    it('reports DELIVERY_LIMIT_REACHED with used and max once the cap is full', async () => {
      await createDelivery(activeCourseId, '2026-27');
      await expect(entitlement.getActivationBlocker(schoolId, activeCourseId)).resolves.toEqual({
        reason: 'DELIVERY_LIMIT_REACHED',
        used: 1,
        max: 1,
      });
    });

    it('does not count INACTIVE deliveries against the cap', async () => {
      const delivery = await createDelivery(activeCourseId, '2026-27');
      await prisma.delivery.update({
        where: { id: delivery.id },
        data: { status: DeliveryStatus.INACTIVE },
      });
      await expect(entitlement.getActivationBlocker(schoolId, activeCourseId)).resolves.toBeNull();
    });
  });

  describe('getDeliveryBlocker', () => {
    it('allows an ACTIVE delivery with course access', async () => {
      const delivery = await createDelivery(activeCourseId, '2026-27');
      await expect(entitlement.getDeliveryBlocker(delivery)).resolves.toBeNull();
    });

    it('reports DELIVERY_NOT_ACTIVE before course access', async () => {
      const delivery = await createDelivery(activeCourseId, '2026-27');
      await prisma.subscription.deleteMany({ where: { schoolId } });
      await expect(
        entitlement.getDeliveryBlocker({ ...delivery, status: DeliveryStatus.INACTIVE }),
      ).resolves.toBe('DELIVERY_NOT_ACTIVE');
    });

    it('reports COURSE_NOT_ACCESSIBLE for an ACTIVE delivery without a current term', async () => {
      const delivery = await createDelivery(activeCourseId, '2026-27');
      await prisma.subscription.deleteMany({ where: { schoolId } });
      await expect(entitlement.getDeliveryBlocker(delivery)).resolves.toBe('COURSE_NOT_ACCESSIBLE');
    });

    it('ignores school status: that is not part of usable-for-writes', async () => {
      const delivery = await createDelivery(activeCourseId, '2026-27');
      await deactivateSchool();
      await expect(entitlement.getDeliveryBlocker(delivery)).resolves.toBeNull();
    });
  });
});
