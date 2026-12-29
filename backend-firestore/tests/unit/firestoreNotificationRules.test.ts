import fs from 'fs';
import path from 'path';

describe('Firestore notification security rules (static verification)', () => {
  const rulesPath = path.resolve(__dirname, '../../firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  const notifBlockMatch = rules.match(/match\s+\/notifications\/\{notificationId\}\s*\{([\s\S]*?)\}/);
  const prefsBlockMatch = rules.match(/match\s+\/notification_preferences\/\{docId\}\s*\{([\s\S]*?)\}/);

  it('explicitly defines per-user notifications subcollection rules', () => {
    expect(notifBlockMatch).not.toBeNull();
  });

  it('restricts read strictly to the owning user', () => {
    expect(notifBlockMatch?.[1]).toMatch(/allow\s+read:\s*if\s+isSelf\(userId\);/);
  });

  it('denies client create and delete on notifications', () => {
    expect(notifBlockMatch?.[1]).toMatch(/allow\s+create,\s*delete:\s*if\s+false;/);
  });

  it('allows owner updates only on read/archive status fields with type checks', () => {
    const block = notifBlockMatch?.[1] || '';
    expect(block).toMatch(/hasOnly\(\['isRead',\s*'read',\s*'isArchived',\s*'archived',\s*'updatedAt'\]\)/);
    expect(block).toMatch(/request\.resource\.data\.isRead\s+is\s+bool/);
    expect(block).toMatch(/request\.resource\.data\.read\s+is\s+bool/);
    expect(block).toMatch(/request\.resource\.data\.isArchived\s+is\s+bool/);
    expect(block).toMatch(/request\.resource\.data\.archived\s+is\s+bool/);
    expect(block).not.toMatch(/recipientId|senderId|actionUrl|actionState|metadata/);
  });

  it('restricts notification preferences to owner read-only and closes legacy root collections', () => {
    expect(prefsBlockMatch?.[1]).toMatch(/allow\s+read:\s*if\s+isSelf\(userId\);/);
    expect(prefsBlockMatch?.[1]).toMatch(/allow\s+write:\s*if\s+false;/);
    expect(rules).toMatch(/match\s+\/notifications\/\{doc\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/);
    expect(rules).toMatch(/match\s+\/notification_analytics\/\{doc\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/);
  });
});
