# Daily study reminders (NOT turned on)

These files are only stored here. A deploy does not install them; reminders start after step 3.

Every day at 08:00 India time the job calls `POST /api/companion/evaluate` on the server itself, page by page. The API
decides who gets something: at most one plan reminder a day, or one a week if the student chose that, nothing if they
turned reminders off, and nothing in their quiet hours. The entry appears in the bell. No email or push is sent.

## Turn on

```bash
cd /var/www/sadhya/backend-firestore

# 1. The secret must be there (prints 1). The API must have been restarted since it was added.
grep -cE '^CRON_SECRET=.+' .env

# 2. A trial with one student. This can send one real reminder.
LIMIT=1 MAX_PAGES=1 bash deploy/reminders/send-reminders.sh

# 3. Install and start
sudo cp deploy/reminders/sadhya-reminders.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now sadhya-reminders.timer
systemctl list-timers sadhya-reminders.timer
```

The first full run is the next 08:00. Every student with open tasks, a near exam date or a useful suggestion is told.

## Look at a run

```bash
journalctl -u sadhya-reminders -n 20
# Reminders: sent=12 evaluated=340 failed=0 pages=7
```

`evaluated` leaves teachers out. `failed` counts students skipped because of an error; the reason is in the API log.
If the job itself fails, `systemctl --failed` lists it. Running it again on the same day sends nothing twice:
`sudo systemctl start sadhya-reminders`.

## Turn off

```bash
sudo systemctl disable --now sadhya-reminders.timer
```
