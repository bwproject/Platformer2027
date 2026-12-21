using UnityEngine;

[RequireComponent(typeof(Collider2D))]
public sealed class Collectible : MonoBehaviour
{
    [SerializeField] private int value = 1;
    [SerializeField] private float bobHeight = 0.12f;
    [SerializeField] private float bobSpeed = 2.5f;
    private Vector3 startPosition;

    private void Awake()
    {
        startPosition = transform.position;
        GetComponent<Collider2D>().isTrigger = true;
    }

    private void Update()
    {
        transform.position = startPosition + Vector3.up * (Mathf.Sin(Time.time * bobSpeed) * bobHeight);
        transform.Rotate(0f, 0f, 70f * Time.deltaTime);
    }

    private void OnTriggerEnter2D(Collider2D other)
    {
        if (!other.CompareTag("Player")) return;
        GameManager.Instance?.Collect(value);
        Destroy(gameObject);
    }
}