using UnityEngine;

public sealed class GameManager : MonoBehaviour
{
    public static GameManager Instance { get; private set; }
    public int Collected { get; private set; }
    public int Total { get; private set; }

    private void Awake()
    {
        if (Instance != null && Instance != this) { Destroy(gameObject); return; }
        Instance = this;
        Total = FindObjectsByType<Collectible>(FindObjectsSortMode.None).Length;
    }

    public void Collect(int amount)
    {
        Collected += amount;
    }

    private void OnGUI()
    {
        GUI.color = Color.white;
        GUI.Box(new Rect(16, 16, 230, 76), GUIContent.none);
        GUI.Label(new Rect(30, 25, 205, 26), $"ПРЕДМЕТЫ: {Collected} / {Total}");
        GUI.Label(new Rect(30, 51, 205, 26), "A/D — ходьба   Space — прыжок");
        GUI.Label(new Rect(30, 72, 205, 26), "S / Ctrl — присесть");
    }
}