import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { EmailService } from '../email/email.service';

@Injectable()
export class ParentService {
  constructor(
    private prisma: PrismaService,
    private emailService: EmailService
  ) {}

  async create(tenantId: string, data: any) {
    const { studentIds, createPortalAccount, password, relation, ...parentData } = data;
    const email: string | null = parentData.email ? String(parentData.email).toLowerCase() : null;
    const linkedStudentIds: string[] = Array.isArray(studentIds) ? studentIds : [];

    const result = await this.prisma.$transaction(async (tx) => {
      let userId: string | undefined = undefined;
      let existingParentId: string | undefined = undefined;

      // 1. CHECK IF PARENT USER ALREADY EXISTS (multi-student support)
      if (email) {
        const existingUser = await tx.user.findFirst({
          where: { tenantId, email },
        });
        if (existingUser) {
          userId = existingUser.id;
          const existingParent = await tx.parent.findUnique({
            where: { userId: existingUser.id },
          });
          if (existingParent) existingParentId = existingParent.id;
        }
      }

      // 2. PARENT EXISTS → JUST LINK THE NEW STUDENT(S)
      if (existingParentId) {
        if (linkedStudentIds.length > 0) {
          const existingLinks = await tx.studentParent.findMany({
            where: { parentId: existingParentId, studentId: { in: linkedStudentIds } },
          });
          const alreadyLinked = existingLinks.map((l) => l.studentId);
          const newLinks = linkedStudentIds.filter((id: string) => !alreadyLinked.includes(id));

          if (newLinks.length > 0) {
            await tx.studentParent.createMany({
              data: newLinks.map((id: string) => ({
                studentId: id,
                parentId: existingParentId!,
                tenantId,
                isPrimary: true,
                relation: relation || 'Parent',
              })),
            });
          }
        }

        const updatedParent = await tx.parent.findUnique({
          where: { id: existingParentId },
          include: {
            studentParents: { include: { student: true } },
            user: { select: { id: true, email: true, isActive: true } },
          },
        });
        if (!updatedParent) throw new NotFoundException('Parent not found after link');

        return { parent: updatedParent, isNewUser: false };
      }

      // 3. PARENT DOES NOT EXIST → CREATE USER + PARENT
      if (createPortalAccount && email && password && !userId) {
        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = await tx.user.create({
          data: {
            tenantId,
            email,
            passwordHash: hashedPassword,
            firstName: parentData.firstName,
            lastName: parentData.lastName,
            role: 'PARENT',
            isActive: true,
          },
        });
        userId = newUser.id;
      } else if (createPortalAccount && !email) {
        throw new BadRequestException('Email is required to create a portal account');
      }

      const createdParent = await tx.parent.create({
        data: {
          ...parentData,
          tenantId,
          userId,
          studentParents: linkedStudentIds.length
            ? {
                create: linkedStudentIds.map((id: string) => ({
                  studentId: id,
                  tenantId,
                  isPrimary: true,
                  relation: relation || 'Parent',
                })),
              }
            : undefined,
        },
        include: {
          studentParents: { include: { student: true } },
          user: { select: { id: true, email: true, isActive: true } },
        },
      });

      return { parent: createdParent, isNewUser: !!userId };
    });

    // 4. SEND WELCOME EMAIL ONLY FOR BRAND-NEW PARENTS
    if (result.isNewUser && result.parent.user?.email && password) {
      this.emailService
        .sendParentWelcomeEmail(
          result.parent.user.email,
          `${result.parent.firstName} ${result.parent.lastName}`,
          password
        )
        .catch((err) => console.error('Failed to send welcome email:', err));
    }

    return {
      ...result.parent,
      students: result.parent.studentParents.map((sp) => sp.student),
    };
  }

  async findAll(tenantId: string) {
    const parents = await this.prisma.parent.findMany({
      where: { tenantId },
      include: {
        studentParents: { include: { student: true } },
        user: { select: { id: true, email: true, isActive: true } },
      },
      orderBy: { lastName: 'asc' },
    });
    return parents.map((parent) => ({
      ...parent,
      students: parent.studentParents.map((sp) => sp.student),
    }));
  }

  async findOne(tenantId: string, id: string) {
    const parent = await this.prisma.parent.findUnique({
      where: { id },
      include: {
        studentParents: { include: { student: true } },
        user: { select: { id: true, email: true, isActive: true } },
      },
    });
    if (!parent) throw new NotFoundException('Parent not found');
    if (parent.tenantId !== tenantId) throw new ForbiddenException('Access denied');
    return { ...parent, students: parent.studentParents.map((sp) => sp.student) };
  }

  async findOneByUserId(userId: string, tenantId: string) {
    const parent = await this.prisma.parent.findUnique({
      where: { userId },
      include: {
        studentParents: { include: { student: true } },
        user: { select: { id: true, email: true, isActive: true } },
      },
    });
    if (!parent) throw new NotFoundException('Parent profile not found for this user');
    if (parent.tenantId !== tenantId) throw new ForbiddenException('Access denied');
    return { ...parent, students: parent.studentParents.map((sp) => sp.student) };
  }

  async getMyChildren(userId: string, tenantId: string) {
    const parent = await this.prisma.parent.findUnique({
      where: { userId, tenantId },
      include: { studentParents: { include: { student: true } } },
    });
    if (!parent) throw new NotFoundException('Parent profile not found');
    return parent.studentParents.map((sp) => sp.student);
  }

  async update(tenantId: string, id: string, data: any) {
    await this.findOne(tenantId, id);
    const { studentIds, password, createPortalAccount, relation, ...updateData } = data;

    if (studentIds !== undefined) {
      await this.prisma.studentParent.deleteMany({ where: { parentId: id } });
      if (Array.isArray(studentIds) && studentIds.length > 0) {
        await this.prisma.studentParent.createMany({
          data: (studentIds as string[]).map((studentId: string) => ({
            studentId,
            parentId: id,
            tenantId,
            isPrimary: true,
            relation: relation || 'Parent',
          })),
        });
      }
    }

    const updatedParent = await this.prisma.parent.update({
      where: { id },
      data: updateData,
      include: {
        studentParents: { include: { student: true } },
        user: { select: { id: true, email: true, isActive: true } },
      },
    });
    return { ...updatedParent, students: updatedParent.studentParents.map((sp) => sp.student) };
  }

  async delete(tenantId: string, id: string) {
    const parent = await this.findOne(tenantId, id);
    return this.prisma.$transaction(async (tx) => {
      if (parent.userId) {
        await tx.user.delete({ where: { id: parent.userId } });
      }
      return tx.parent.delete({ where: { id } });
    });
  }
}