/**
 * @file automation.controller.ts
 * @description Controller for Scholarly Automation Studio APIs with tenant isolation and RBAC.
 */

import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { automationExecutionRepository } from '../core/automation/engine/AutomationExecutionRepository';
import { automationEngine } from '../core/automation/engine/AutomationEngine';
import { workflowNodeRegistry } from '../core/automation/registry/WorkflowNodeRegistry';
import {
  WorkflowDefinitionSchema,
  validateWorkflowGraph
} from '../core/automation/schemas/workflow.schema';
import { WorkflowDefinition, WorkflowVersion } from '../core/automation/types/workflow.types';
import { isElevatedAdmin, isSuperAdmin } from '../middlewares/auth';
import { logger } from '../utils/logger';

const WRITABLE_WORKFLOW_FIELDS = [
  'name',
  'description',
  'trigger',
  'nodes',
  'edges',
  'variables',
] as const;

export class AutomationController {
  /**
   * Fail-closed helper to verify tenant ownership of a workflow.
   * - super_admin can manage SYSTEM and all ORGANIZATION workflows.
   * - admin can manage ONLY workflows in their own organizationId (never SYSTEM, never tenantless).
   */
  private checkTenantAccess(req: Request, workflow: WorkflowDefinition): boolean {
    if (isSuperAdmin(req)) return true;
    if (!isElevatedAdmin(req)) return false;
    if (workflow.scope === 'SYSTEM') return false;
    const userOrg = (req.user as any)?.organizationId;
    if (!userOrg || !workflow.organizationId) return false;
    return workflow.organizationId === userOrg;
  }

  private pickWritableFields(body: Record<string, unknown>): Partial<WorkflowDefinition> {
    const out: Record<string, unknown> = {};
    for (const key of WRITABLE_WORKFLOW_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(body, key) && body[key] !== undefined) {
        out[key] = body[key];
      }
    }
    return out as Partial<WorkflowDefinition>;
  }

  /**
   * Get available node catalog for visual canvas.
   */
  getNodeCatalog = async (_req: Request, res: Response): Promise<void> => {
    try {
      const catalog = workflowNodeRegistry.getCatalog();
      res.json({ success: true, catalog });
    } catch (err: any) {
      logger.error(`[AutomationController] getNodeCatalog failed: ${err.message}`);
      res.status(500).json({ success: false, error: err.message });
    }
  };

  /**
   * List workflows with fail-closed tenant isolation.
   */
  listWorkflows = async (req: Request, res: Response): Promise<void> => {
    try {
      const userOrg = (req.user as any)?.organizationId as string | undefined;
      if (isSuperAdmin(req)) {
        const scope = req.query.scope as string | undefined;
        const ownerId = (req.query.ownerId as string | undefined) || undefined;
        const workflows = await automationExecutionRepository.listWorkflows(scope, ownerId);
        res.json({ success: true, workflows });
        return;
      }

      if (!userOrg) {
        res.json({ success: true, workflows: [] });
        return;
      }

      const workflows = await automationExecutionRepository.listWorkflows('ORGANIZATION', userOrg);
      res.json({ success: true, workflows });
    } catch (err: any) {
      logger.error(`[AutomationController] listWorkflows failed: ${err.message}`);
      res.status(500).json({ success: false, error: err.message });
    }
  };

  /**
   * Create a new workflow draft.
   */
  createWorkflow = async (req: Request, res: Response): Promise<void> => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const requestedScope = body.scope;
      if (requestedScope === 'SYSTEM' && !isSuperAdmin(req)) {
        res.status(403).json({ success: false, error: 'Forbidden: Only super_admin can create SYSTEM workflows.' });
        return;
      }

      const scope: WorkflowDefinition['scope'] =
        requestedScope === 'SYSTEM' && isSuperAdmin(req) ? 'SYSTEM' : 'ORGANIZATION';
      const userOrg = (req.user as any)?.organizationId as string | undefined;
      if (scope === 'ORGANIZATION' && !userOrg && !isSuperAdmin(req)) {
        res.status(403).json({ success: false, error: 'Forbidden: Missing organization assignment.' });
        return;
      }
      const organizationId = scope === 'SYSTEM' ? 'platform' : (userOrg || (typeof body.organizationId === 'string' && isSuperAdmin(req) ? body.organizationId : 'platform'));

      const id = `wf_${uuidv4().slice(0, 8)}`;
      const now = Date.now();
      const allowed = this.pickWritableFields(body);

      const newWorkflow: WorkflowDefinition = {
        id,
        scope,
        organizationId,
        name: typeof allowed.name === 'string' && allowed.name.trim() ? allowed.name.trim() : 'Untitled Automation',
        description: typeof allowed.description === 'string' ? allowed.description : '',
        version: 1,
        status: 'DRAFT',
        trigger: (allowed.trigger as WorkflowDefinition['trigger']) || {
          type: 'EVENT',
          eventType: 'learning.quiz_completed'
        },
        nodes: (allowed.nodes as WorkflowDefinition['nodes']) || [
          {
            id: 'trigger_1',
            type: 'TRIGGER_EVENT',
            label: 'Quiz Completed',
            category: 'Trigger',
            position: { x: 250, y: 100 },
            config: { eventType: 'learning.quiz_completed' }
          }
        ],
        edges: (allowed.edges as WorkflowDefinition['edges']) || [],
        variables: (allowed.variables as WorkflowDefinition['variables']) || {},
        createdBy: req.user?.uid || 'admin',
        updatedBy: req.user?.uid || 'admin',
        createdAt: now,
        updatedAt: now
      };

      const parseResult = WorkflowDefinitionSchema.safeParse(newWorkflow);
      if (!parseResult.success) {
        res.status(400).json({
          success: false,
          error: 'Validation failed',
          details: parseResult.error.errors
        });
        return;
      }

      await automationExecutionRepository.saveWorkflow(newWorkflow);
      res.status(201).json({ success: true, workflow: newWorkflow });
    } catch (err: any) {
      logger.error(`[AutomationController] createWorkflow failed: ${err.message}`);
      res.status(500).json({ success: false, error: err.message });
    }
  };

  /**
   * Get workflow by ID with tenant guard.
   */
  getWorkflow = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const workflow = await automationExecutionRepository.getWorkflow(id);
      if (!workflow) {
        res.status(404).json({ success: false, error: 'Workflow not found.' });
        return;
      }

      if (!this.checkTenantAccess(req, workflow)) {
        res.status(403).json({ success: false, error: 'Forbidden: Cross-tenant access denied' });
        return;
      }

      res.json({ success: true, workflow });
    } catch (err: any) {
      logger.error(`[AutomationController] getWorkflow failed: ${err.message}`);
      res.status(500).json({ success: false, error: err.message });
    }
  };

  /**
   * Update workflow draft with tenant guard.
   */
  updateWorkflow = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const existing = await automationExecutionRepository.getWorkflow(id);
      if (!existing) {
        res.status(404).json({ success: false, error: 'Workflow not found.' });
        return;
      }

      if (!this.checkTenantAccess(req, existing)) {
        res.status(403).json({ success: false, error: 'Forbidden: Cross-tenant access denied' });
        return;
      }

      const rawBody = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const FORBIDDEN_FIELDS = ['scope', 'status', 'version', 'activeVersionId', 'createdBy', 'createdAt', 'organizationId', 'teacherId', 'classId', 'id'];
      const attemptedForbidden = FORBIDDEN_FIELDS.filter(f => Object.prototype.hasOwnProperty.call(rawBody, f));
      if (attemptedForbidden.length > 0) {
        res.status(400).json({
          success: false,
          error: `Cannot modify protected workflow fields: ${attemptedForbidden.join(', ')}`
        });
        return;
      }

      const updated: WorkflowDefinition = {
        ...existing,
        ...this.pickWritableFields(rawBody),
        id,
        scope: existing.scope,
        status: existing.status,
        version: existing.version,
        activeVersionId: existing.activeVersionId,
        organizationId: existing.organizationId,
        teacherId: existing.teacherId,
        classId: existing.classId,
        createdBy: existing.createdBy,
        createdAt: existing.createdAt,
        updatedBy: req.user?.uid || 'admin',
        updatedAt: Date.now()
      };

      const parseResult = WorkflowDefinitionSchema.safeParse(updated);
      if (!parseResult.success) {
        res.status(400).json({
          success: false,
          error: 'Validation failed',
          details: parseResult.error.errors
        });
        return;
      }

      await automationExecutionRepository.saveWorkflow(updated);
      res.json({ success: true, workflow: updated });
    } catch (err: any) {
      logger.error(`[AutomationController] updateWorkflow failed: ${err.message}`);
      res.status(500).json({ success: false, error: err.message });
    }
  };

  /**
   * Validate and activate workflow (publishes a new immutable version).
   */
  activateWorkflow = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const workflow = await automationExecutionRepository.getWorkflow(id);
      if (!workflow) {
        res.status(404).json({ success: false, error: 'Workflow not found.' });
        return;
      }

      if (!this.checkTenantAccess(req, workflow)) {
        res.status(403).json({ success: false, error: 'Forbidden: Cross-tenant access denied' });
        return;
      }

      const validation = validateWorkflowGraph(workflow);
      if (!validation.valid) {
        res.status(400).json({
          success: false,
          error: 'Graph validation failed.',
          errors: validation.errors
        });
        return;
      }

      const newVersionNum = workflow.version + 1;
      const versionId = `v${newVersionNum}_${Date.now()}`;

      const versionRecord: WorkflowVersion = {
        id: versionId,
        workflowId: workflow.id,
        versionNumber: newVersionNum,
        definitionSnapshot: { ...workflow, status: 'ACTIVE', version: newVersionNum },
        publishedBy: req.user?.uid || 'admin',
        publishedAt: Date.now(),
        status: 'ACTIVE'
      };

      await automationExecutionRepository.saveVersion(versionRecord);

      workflow.status = 'ACTIVE';
      workflow.version = newVersionNum;
      workflow.activeVersionId = versionId;
      workflow.updatedAt = Date.now();

      await automationExecutionRepository.saveWorkflow(workflow);

      res.json({ success: true, workflow, version: versionRecord });
    } catch (err: any) {
      logger.error(`[AutomationController] activateWorkflow failed: ${err.message}`);
      res.status(500).json({ success: false, error: err.message });
    }
  };

  /**
   * Pause an active workflow.
   */
  pauseWorkflow = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const workflow = await automationExecutionRepository.getWorkflow(id);
      if (!workflow) {
        res.status(404).json({ success: false, error: 'Workflow not found.' });
        return;
      }

      if (!this.checkTenantAccess(req, workflow)) {
        res.status(403).json({ success: false, error: 'Forbidden: Cross-tenant access denied' });
        return;
      }

      workflow.status = 'PAUSED';
      workflow.updatedAt = Date.now();
      await automationExecutionRepository.saveWorkflow(workflow);

      res.json({ success: true, workflow });
    } catch (err: any) {
      logger.error(`[AutomationController] pauseWorkflow failed: ${err.message}`);
      res.status(500).json({ success: false, error: err.message });
    }
  };

  /**
   * Run workflow in safe simulation test mode with tenant enforcement.
   */
  testWorkflow = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const { sampleEvent } = req.body;

      const workflow = await automationExecutionRepository.getWorkflow(id);
      if (!workflow) {
        res.status(404).json({ success: false, error: 'Workflow not found.' });
        return;
      }

      if (!this.checkTenantAccess(req, workflow)) {
        res.status(403).json({ success: false, error: 'Forbidden: Cross-tenant access denied' });
        return;
      }

      // Restrict simulation target: only super_admin may supply an arbitrary studentId;
      // otherwise simulate strictly against the authenticated caller's own uid.
      const requestedStudentId = typeof req.body?.studentId === 'string' && req.body.studentId.trim()
        ? req.body.studentId.trim()
        : undefined;
      if (requestedStudentId && requestedStudentId !== req.user?.uid && !isSuperAdmin(req)) {
        res.status(403).json({
          success: false,
          error: 'Forbidden: Only super_admin may simulate workflows as another user.'
        });
        return;
      }
      const studentId = requestedStudentId || req.user?.uid || 'test_student_sim';
      const rawSampleEvent = req.body?.sampleEvent && typeof req.body.sampleEvent === 'object' ? req.body.sampleEvent : {};

      const execution = await automationEngine.startExecution(
        workflow,
        rawSampleEvent,
        {
          studentId,
          organizationId: workflow.organizationId,
          isSimulation: true,
          triggeredBy: `manual_test:${req.user?.uid || 'admin'}`
        }
      );

      res.json({ success: true, execution });
    } catch (err: any) {
      logger.error(`[AutomationController] testWorkflow failed: ${err.message}`);
      res.status(500).json({ success: false, error: err.message });
    }
  };

  /**
   * List executions for a workflow with tenant guard.
   */
  listExecutions = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const workflow = await automationExecutionRepository.getWorkflow(id);
      if (!workflow) {
        res.status(404).json({ success: false, error: 'Workflow not found.' });
        return;
      }

      if (!this.checkTenantAccess(req, workflow)) {
        res.status(403).json({ success: false, error: 'Forbidden: Cross-tenant access denied' });
        return;
      }

      const executions = await automationExecutionRepository.listExecutions(id);
      res.json({ success: true, executions });
    } catch (err: any) {
      logger.error(`[AutomationController] listExecutions failed: ${err.message}`);
      res.status(500).json({ success: false, error: err.message });
    }
  };

  /**
   * Get detailed execution trace including node executions.
   */
  getExecutionDetail = async (req: Request, res: Response): Promise<void> => {
    try {
      const { executionId } = req.params;
      const execution = await automationExecutionRepository.getExecution(executionId);
      if (!execution) {
        res.status(404).json({ success: false, error: 'Execution record not found.' });
        return;
      }

      const workflow = await automationExecutionRepository.getWorkflow(execution.workflowId);
      if (workflow) {
        if (!this.checkTenantAccess(req, workflow)) {
          res.status(403).json({ success: false, error: 'Forbidden: Cross-tenant access denied' });
          return;
        }
      } else if (!isSuperAdmin(req)) {
        const userOrg = (req.user as any)?.organizationId;
        if (!isElevatedAdmin(req) || !userOrg || !execution.organizationId || execution.organizationId !== userOrg) {
          res.status(403).json({ success: false, error: 'Forbidden: Cross-tenant access denied' });
          return;
        }
      }

      const nodeExecutions = await automationExecutionRepository.listNodeExecutions(executionId);

      res.json({
        success: true,
        execution,
        nodeExecutions
      });
    } catch (err: any) {
      logger.error(`[AutomationController] getExecutionDetail failed: ${err.message}`);
      res.status(500).json({ success: false, error: err.message });
    }
  };
}

export const automationController = new AutomationController();
