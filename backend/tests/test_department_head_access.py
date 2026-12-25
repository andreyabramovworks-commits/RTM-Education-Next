import uuid
from types import SimpleNamespace

from app.knowledge import visible_article_ids_with_data


def test_department_head_grant_moves_with_org_structure():
    folder_id = uuid.uuid4()
    article_id = uuid.uuid4()
    placement = SimpleNamespace(folder_id=folder_id, article_id=article_id)
    grant = SimpleNamespace(subject_type="department_head", subject_id="42",
                            target_type="article", target_id=article_id)
    department = SimpleNamespace(bitrix_id=42, parent_id=None, head_bitrix_id=5)
    old_head = SimpleNamespace(bitrix_id=5, department_ids=[], effective_role="employee")
    new_head = SimpleNamespace(bitrix_id=6, department_ids=[], effective_role="employee")

    assert visible_article_ids_with_data(old_head, [], [placement], {42: department}, [grant]) == {article_id}
    assert visible_article_ids_with_data(new_head, [], [placement], {42: department}, [grant]) == set()

    department.head_bitrix_id = 6
    assert visible_article_ids_with_data(old_head, [], [placement], {42: department}, [grant]) == set()
    assert visible_article_ids_with_data(new_head, [], [placement], {42: department}, [grant]) == {article_id}
