"""Creates a sample test Excel file for the pipeline."""
import json
import openpyxl

wb = openpyxl.Workbook()
ws = wb.active
ws.title = "Certifications"

# Headers
ws.append([
    "certificate_name",
    "certificate_url",
    "exam_resource_url",
    "canonical_skills_json",
    "blob_skills_json",
])

canonical_skills = json.dumps([
    {
        "skill_name": "AWS Backup",
        "proficiency": "intermediate",
        "score": 0.50,
        "level": 5,
        "explanation": "Core backup service for AWS resources",
        "description": "Manages automated backups across AWS services",
        "domain": "Cloud Operations",
        "topic": "Data Protection",
        "source": "canonical"
    },
    {
        "skill_name": "RDS Proxy",
        "proficiency": "proficient",
        "score": 0.65,
        "level": 6,
        "explanation": "Advanced database connection management",
        "description": "Manages database connection pooling for RDS instances",
        "domain": "Cloud Operations",
        "topic": "Database Management",
        "source": "canonical"
    },
    {
        "skill_name": "AWS Budgets",
        "proficiency": "intermediate",
        "score": 0.50,
        "level": 5,
        "explanation": "Cost monitoring and alerting",
        "description": "Sets custom cost and usage budgets with alerts",
        "domain": "Cloud FinOps",
        "topic": "Cost Management",
        "source": "canonical"
    },
])

# One test row — exam guide PDF is a real public AWS PDF
ws.append([
    "AWS SysOps Administrator Associate",
    "https://aws.amazon.com/certification/certified-sysops-admin-associate/",
    "https://d1.awsstatic.com/training-and-certification/docs-sysops-associate/AWS-Certified-SysOps-Administrator-Associate_Exam-Guide.pdf",
    canonical_skills,
    "",  # no pre-existing blob — pipeline will extract from PDF
])

wb.save("test_input.xlsx")
print("Created test_input.xlsx")
