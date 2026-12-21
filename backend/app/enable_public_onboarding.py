"""Mark the reviewed tutorial campaigns as opt-in onboarding content.

Run once after a production backup. Existing attempts and completions are preserved.
"""

from sqlalchemy import select

from app.db import SessionLocal
from app.models import AssignmentCampaign

TITLES = {
    'Курс: как пользоваться РТМ Обучением',
    'Обновление 1: подтверждение чтения',
    'Обновление 2: короткий тест',
}


def main() -> None:
    with SessionLocal.begin() as db:
        rows = list(db.scalars(select(AssignmentCampaign).where(
            AssignmentCampaign.title.in_(TITLES)).with_for_update()))
        if len(rows) != len(TITLES) or {row.title for row in rows} != TITLES:
            raise RuntimeError('The three reviewed tutorial campaigns were not found')
        for campaign in rows:
            campaign.recipient_policy = {**(campaign.recipient_policy or {}), 'onboarding_public': True}
            campaign.notify_enabled = False
            campaign.task_enabled = False
        print('Enabled opt-in onboarding for:', ', '.join(sorted(TITLES)))


if __name__ == '__main__':
    main()
